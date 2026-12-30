import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupportedLocale } from '@/locales/types'
import {
  TINY_ASR_MODELS,
  TINY_ASR_MODEL_BASE_URL,
  createTinyAsrClient,
  isTinyAsrSupported,
  type TinyAsrClientHandlers,
  type TinyAsrProgress
} from '@/services/tinyAsrService'

type MainToWorker =
  | { type: 'init'; wasm: ArrayBuffer; vad: ArrayBuffer }
  | { type: 'load'; model: ArrayBuffer }
  | { type: 'start'; lang: string }
  | { type: 'audio'; samples: Float32Array }
  | { type: 'stop' }

const autoReplies: { [K in MainToWorker['type']]: string } = {
  init: 'ready',
  load: 'loaded',
  start: 'started',
  audio: '',
  stop: 'stopped'
}

interface PostedMessage {
  data: MainToWorker
  transfer?: unknown[]
}

type WorkerListener = (event: { data?: unknown; message?: string }) => void

class FakeWorker {
  static instances: FakeWorker[] = []
  static autoReply = true

  url: string
  messages: PostedMessage[] = []
  terminated = false
  terminateCalls = 0
  private listeners = new Map<string, Set<WorkerListener>>()

  constructor(url: string | URL) {
    this.url = String(url)
    FakeWorker.instances.push(this)
  }

  addEventListener(type: string, listener: WorkerListener): void {
    const listeners = this.listeners.get(type) ?? new Set<WorkerListener>()
    listeners.add(listener)
    this.listeners.set(type, listeners)
  }

  postMessage(data: MainToWorker, transfer?: unknown[]): void {
    this.messages.push({ data, transfer })
    if (!FakeWorker.autoReply) return
    const reply = autoReplies[data.type]
    if (reply) {
      queueMicrotask(() => {
        this.dispatch('message', { data: { type: reply } })
      })
    }
  }

  terminate(): void {
    this.terminated = true
    this.terminateCalls += 1
    this.listeners.clear()
  }

  emitMessage(data: unknown): void {
    this.dispatch('message', { data })
  }

  emitError(message: string): void {
    this.dispatch('error', { message })
  }

  listener(type: string): WorkerListener | undefined {
    return [...(this.listeners.get(type) ?? [])][0]
  }

  private dispatch(type: string, event: { data?: unknown; message?: string }): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
}

const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0])
const vadBytes = new Uint8Array([10, 20, 30, 40, 50])
const modelBytes = new Uint8Array(Array.from({ length: 100 }, (_, index) => index))

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function streamResponse(
  bytes: Uint8Array,
  options: { chunkSize?: number; contentLength?: string | null } = {}
): Response {
  const chunkSize = options.chunkSize ?? Math.max(bytes.byteLength, 1)
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
        controller.enqueue(bytes.slice(offset, offset + chunkSize))
      }
      controller.close()
    }
  })
  const headers = new Headers()
  if (options.contentLength !== null) {
    headers.set('content-length', options.contentLength ?? String(bytes.byteLength))
  }
  return new Response(stream, { status: 200, headers })
}

interface FetchMockOptions {
  gzipModel?: boolean
  modelChunkSize?: number
  contentLength?: string | null
  modelStatus?: number
  wasmStatus?: number
}

interface FetchMock {
  fetch: typeof fetch
  urls: string[]
}

function createFetchMock(options: FetchMockOptions = {}): FetchMock {
  const urls: string[] = []
  const fetchFn: typeof fetch = (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    urls.push(url)
    if (url.endsWith('/tinyasr/tinyasr.wasm')) {
      if (options.wasmStatus && options.wasmStatus !== 200) {
        return Promise.resolve(new Response(null, { status: options.wasmStatus }))
      }
      return Promise.resolve(new Response(toArrayBuffer(wasmBytes), { status: 200 }))
    }
    if (url.endsWith('/tinyasr/silero_vad.onnx.gz')) {
      return Promise.resolve(new Response(toArrayBuffer(gzipSync(vadBytes)), { status: 200 }))
    }
    if (url.startsWith(TINY_ASR_MODEL_BASE_URL)) {
      if (options.modelStatus && options.modelStatus !== 200) {
        return Promise.resolve(new Response(null, { status: options.modelStatus }))
      }
      const payload = options.gzipModel === false ? modelBytes : gzipSync(modelBytes)
      return Promise.resolve(
        streamResponse(payload, {
          chunkSize: options.modelChunkSize,
          contentLength: options.contentLength
        })
      )
    }
    return Promise.resolve(new Response(null, { status: 404 }))
  }
  return { fetch: fetchFn, urls }
}

function postedTypes(worker: FakeWorker): string[] {
  return worker.messages.map((entry) => entry.data.type)
}

function workerAt(index: number): FakeWorker {
  const worker = FakeWorker.instances[index]
  if (!worker) throw new Error(`worker ${String(index)} was not created`)
  return worker
}

function messageAt(worker: FakeWorker, index: number): MainToWorker {
  const message = worker.messages[index]
  if (!message) throw new Error(`message ${String(index)} was not posted`)
  return message.data
}

function postedAt(worker: FakeWorker, index: number): PostedMessage {
  const message = worker.messages[index]
  if (!message) throw new Error(`message ${String(index)} was not posted`)
  return message
}

function lastMessage(worker: FakeWorker): MainToWorker {
  const message = worker.messages[worker.messages.length - 1]
  if (!message) throw new Error('worker has no messages')
  return message.data
}

function fakeWorkersReset(): void {
  FakeWorker.instances = []
  FakeWorker.autoReply = true
}

const nativeFetch = globalThis.fetch
const nativeDecompressionStream = globalThis.DecompressionStream
const nativeWebAssembly = globalThis.WebAssembly

describe('tinyAsrService', () => {
  let receivedWords: (readonly string[])[]
  let receivedErrors: Error[]
  let fetchMock: FetchMock

  function handlers(): TinyAsrClientHandlers {
    return {
      onWords: (words) => {
        receivedWords.push(words)
      },
      onError: (error) => {
        receivedErrors.push(error)
      }
    }
  }

  function lastError(): Error {
    const error = receivedErrors[receivedErrors.length - 1]
    if (!error) throw new Error('no error was reported')
    return error
  }

  beforeEach(() => {
    fakeWorkersReset()
    receivedWords = []
    receivedErrors = []
    fetchMock = createFetchMock()
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('fetch', fetchMock.fetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('isTinyAsrSupported', () => {
    it('requires window, Worker, WebAssembly, fetch and DecompressionStream', () => {
      expect(isTinyAsrSupported()).toBe(true)

      vi.stubGlobal('Worker', undefined)
      expect(isTinyAsrSupported()).toBe(false)
      vi.stubGlobal('Worker', FakeWorker)

      vi.stubGlobal('WebAssembly', undefined)
      expect(isTinyAsrSupported()).toBe(false)
      vi.stubGlobal('WebAssembly', nativeWebAssembly)

      vi.stubGlobal('fetch', undefined)
      expect(isTinyAsrSupported()).toBe(false)
      vi.stubGlobal('fetch', nativeFetch)

      vi.stubGlobal('DecompressionStream', undefined)
      expect(isTinyAsrSupported()).toBe(false)
      vi.stubGlobal('DecompressionStream', nativeDecompressionStream)

      vi.stubGlobal('window', undefined)
      expect(isTinyAsrSupported()).toBe(false)
    })
  })

  describe('prepare', () => {
    it('initializes the worker and streams the gzipped locale pack with progress', async () => {
      const progress: TinyAsrProgress[] = []
      const client = createTinyAsrClient(handlers())

      await client.prepare('en', (update) => progress.push(update))

      expect(fetchMock.urls).toEqual([
        '/tinyasr/tinyasr.wasm',
        '/tinyasr/silero_vad.onnx.gz',
        `${TINY_ASR_MODEL_BASE_URL}en-ru-uk.tzf.gz`
      ])
      expect(FakeWorker.instances).toHaveLength(1)
      const worker = workerAt(0)
      expect(worker.url).toBe('/tinyasr/worker.js')
      expect(postedTypes(worker)).toEqual(['init', 'load'])

      const init = messageAt(worker, 0)
      if (init.type !== 'init') throw new Error('expected init message')
      expect(new Uint8Array(init.wasm)).toEqual(wasmBytes)
      expect(new Uint8Array(init.vad)).toEqual(vadBytes)
      expect(postedAt(worker, 0).transfer).toEqual([init.wasm, init.vad])

      const load = messageAt(worker, 1)
      if (load.type !== 'load') throw new Error('expected load message')
      expect(new Uint8Array(load.model)).toEqual(modelBytes)
      expect(postedAt(worker, 1).transfer).toEqual([load.model])

      const compressedSize = gzipSync(modelBytes).byteLength
      expect(progress[0]).toEqual({ loadedBytes: 0, totalBytes: compressedSize })
      expect(progress[progress.length - 1]).toEqual({
        loadedBytes: compressedSize,
        totalBytes: compressedSize
      })
    })

    it('reports chunked progress, accepts plain payloads, and allows a null total', async () => {
      fetchMock = createFetchMock({
        gzipModel: false,
        modelChunkSize: 30,
        contentLength: null
      })
      vi.stubGlobal('fetch', fetchMock.fetch)
      const progress: TinyAsrProgress[] = []
      const client = createTinyAsrClient(handlers())

      await client.prepare('en', (update) => progress.push(update))

      expect(progress).toEqual([
        { loadedBytes: 0, totalBytes: null },
        { loadedBytes: 30, totalBytes: null },
        { loadedBytes: 60, totalBytes: null },
        { loadedBytes: 90, totalBytes: null },
        { loadedBytes: 100, totalBytes: null }
      ])
      const load = messageAt(workerAt(0), 1)
      if (load.type !== 'load') throw new Error('expected load message')
      expect(new Uint8Array(load.model)).toEqual(modelBytes)
    })

    it('maps every locale to its pack file and language code', async () => {
      expect(TINY_ASR_MODELS).toEqual({
        en: { file: 'en-ru-uk.tzf.gz', lang: 'en' },
        es: { file: 'en-es-it-pt.tzf.gz', lang: 'es' },
        de: { file: 'fr-de.tzf.gz', lang: 'de' }
      })
      expect(TINY_ASR_MODEL_BASE_URL).toBe(
        'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/'
      )

      for (const locale of Object.keys(TINY_ASR_MODELS) as SupportedLocale[]) {
        fakeWorkersReset()
        fetchMock = createFetchMock()
        vi.stubGlobal('fetch', fetchMock.fetch)
        const client = createTinyAsrClient(handlers())

        await client.prepare(locale)
        expect(fetchMock.urls).toContain(
          `${TINY_ASR_MODEL_BASE_URL}${TINY_ASR_MODELS[locale].file}`
        )
        await client.start()

        expect(lastMessage(workerAt(0))).toEqual({
          type: 'start',
          lang: TINY_ASR_MODELS[locale].lang
        })
        client.dispose()
      }
    })

    it('disposes the previous worker when preparing another locale and skips a loaded locale', async () => {
      const client = createTinyAsrClient(handlers())

      await client.prepare('en')
      await client.prepare('de')

      expect(FakeWorker.instances).toHaveLength(2)
      const first = workerAt(0)
      const second = workerAt(1)
      expect(first.terminated).toBe(true)
      expect(second.terminated).toBe(false)
      expect(fetchMock.urls).toContain(`${TINY_ASR_MODEL_BASE_URL}fr-de.tzf.gz`)

      const requestCount = fetchMock.urls.length
      await client.prepare('de')
      expect(FakeWorker.instances).toHaveLength(2)
      expect(fetchMock.urls).toHaveLength(requestCount)
    })

    it('rejects a failed model download and retries with a fresh worker', async () => {
      fetchMock = createFetchMock({ modelStatus: 503 })
      vi.stubGlobal('fetch', fetchMock.fetch)
      const client = createTinyAsrClient(handlers())

      await expect(client.prepare('en')).rejects.toThrow('503')
      expect(workerAt(0).terminated).toBe(true)

      fetchMock = createFetchMock()
      vi.stubGlobal('fetch', fetchMock.fetch)
      await client.prepare('en')
      expect(FakeWorker.instances).toHaveLength(2)
      expect(workerAt(1).terminated).toBe(false)
    })

    it('rejects a failed runtime download without leaking the worker', async () => {
      fetchMock = createFetchMock({ wasmStatus: 404 })
      vi.stubGlobal('fetch', fetchMock.fetch)
      const client = createTinyAsrClient(handlers())

      await expect(client.prepare('en')).rejects.toThrow('404')
      expect(workerAt(0).terminated).toBe(true)
    })

    it('aborts a stalled model download on dispose and retries cleanly afterwards', async () => {
      const base = createFetchMock()
      const requests: { url: string; signal?: AbortSignal | null }[] = []
      let cancelled = false
      const fetchWithStalledModel: typeof fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        requests.push({ url, signal: init?.signal })
        if (!url.startsWith(TINY_ASR_MODEL_BASE_URL)) return base.fetch(input, init)
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2, 3]))
          },
          cancel() {
            cancelled = true
          }
        })
        return Promise.resolve(
          new Response(stream, { status: 200, headers: { 'content-length': '100' } })
        )
      }
      vi.stubGlobal('fetch', fetchWithStalledModel)
      const progress: TinyAsrProgress[] = []
      const client = createTinyAsrClient(handlers())

      const preparePromise = client.prepare('en', (update) => progress.push(update))
      await vi.waitFor(() => {
        expect(progress).toEqual([
          { loadedBytes: 0, totalBytes: 100 },
          { loadedBytes: 3, totalBytes: 100 }
        ])
      })

      client.dispose()

      await expect(preparePromise).rejects.toThrow('disposed')
      expect(cancelled).toBe(true)
      expect(requests.map((request) => request.url)).toEqual([
        '/tinyasr/tinyasr.wasm',
        '/tinyasr/silero_vad.onnx.gz',
        `${TINY_ASR_MODEL_BASE_URL}en-ru-uk.tzf.gz`
      ])
      expect(requests.every((request) => request.signal?.aborted === true)).toBe(true)
      expect(progress).toHaveLength(2)
      expect(workerAt(0).terminated).toBe(true)

      vi.stubGlobal('fetch', base.fetch)
      await client.prepare('en')
      expect(FakeWorker.instances).toHaveLength(2)
      expect(workerAt(0).terminated).toBe(true)
      expect(workerAt(1).terminated).toBe(false)
      await expect(client.start()).resolves.toBeUndefined()
    })
  })

  describe('worker protocol', () => {
    it('starts, pushes audio only while active, forwards words, and stops idempotently', async () => {
      const client = createTinyAsrClient(handlers())
      await client.prepare('en')
      const worker = workerAt(0)

      client.pushAudio(new Float32Array(640))
      expect(postedTypes(worker)).toEqual(['init', 'load'])

      FakeWorker.autoReply = false
      const startPromise = client.start()
      await vi.waitFor(() => {
        expect(postedTypes(worker)).toContain('start')
      })
      expect(lastMessage(worker)).toEqual({ type: 'start', lang: 'en' })
      worker.emitMessage({ type: 'started' })
      await startPromise

      const samples = new Float32Array([0.1, 0.2, 0.3])
      client.pushAudio(samples)
      const audio = postedAt(worker, worker.messages.length - 1)
      expect(audio.data).toEqual({ type: 'audio', samples })
      expect(audio.transfer).toEqual([samples.buffer])

      worker.emitMessage({ type: 'committed', words: ['witch', 'hello'] })
      worker.emitMessage({ type: 'committed', words: ['witches'] })
      expect(receivedWords).toEqual([['witch', 'hello'], ['witches']])

      const stopPromise = client.stop()
      await vi.waitFor(() => {
        expect(lastMessage(worker)).toEqual({ type: 'stop' })
      })
      worker.emitMessage({ type: 'stopped' })
      await stopPromise

      await client.stop()
      expect(postedTypes(worker).filter((type) => type === 'stop')).toHaveLength(1)

      client.pushAudio(new Float32Array(640))
      expect(postedTypes(worker).filter((type) => type === 'audio')).toHaveLength(1)
    })

    it('queues overlapping start waiters and settles both in order', async () => {
      const client = createTinyAsrClient(handlers())
      await client.prepare('en')
      const worker = workerAt(0)
      FakeWorker.autoReply = false

      const settled: number[] = []
      const first = client.start().then(() => settled.push(1))
      const second = client.start().then(() => settled.push(2))
      await vi.waitFor(() => {
        expect(postedTypes(worker).filter((type) => type === 'start')).toHaveLength(2)
      })

      worker.emitMessage({ type: 'started' })
      await first
      expect(settled).toEqual([1])

      worker.emitMessage({ type: 'started' })
      await second
      expect(settled).toEqual([1, 2])
    })

    it('rejects start before prepare and when the worker reports an error', async () => {
      const client = createTinyAsrClient(handlers())
      await expect(client.start()).rejects.toThrow('prepared')

      await client.prepare('en')
      const worker = workerAt(0)
      FakeWorker.autoReply = false
      const startPromise = client.start()
      await vi.waitFor(() => {
        expect(lastMessage(worker).type).toBe('start')
      })
      worker.emitMessage({ type: 'error', message: 'cannot start' })

      await expect(startPromise).rejects.toThrow('cannot start')
      expect(receivedErrors).toHaveLength(1)
      expect(lastError().message).toBe('cannot start')
      expect(worker.terminated).toBe(true)
    })

    it('reports worker errors through onError and keeps the client retryable', async () => {
      FakeWorker.autoReply = false
      const client = createTinyAsrClient(handlers())
      const preparePromise = client.prepare('en')
      await vi.waitFor(() => {
        expect(workerAt(0).messages).toHaveLength(1)
      })
      const first = workerAt(0)
      first.emitMessage({ type: 'ready' })
      await vi.waitFor(() => {
        expect(first.messages).toHaveLength(2)
      })
      first.emitMessage({ type: 'error', message: 'bad model' })

      await expect(preparePromise).rejects.toThrow('bad model')
      expect(receivedErrors).toHaveLength(1)
      expect(first.terminated).toBe(true)

      FakeWorker.autoReply = true
      await client.prepare('en')
      expect(FakeWorker.instances).toHaveLength(2)
      await expect(client.start()).resolves.toBeUndefined()
    })

    it('reports worker runtime errors during a session', async () => {
      const client = createTinyAsrClient(handlers())
      await client.prepare('en')
      await client.start()
      const worker = workerAt(0)

      worker.emitError('worker crashed')

      expect(receivedErrors).toHaveLength(1)
      expect(lastError().message).toContain('worker crashed')
      expect(worker.terminated).toBe(true)
      await expect(client.start()).rejects.toThrow('prepared')
    })

    it('disposes idempotently, rejects pending work, and ignores late worker messages', async () => {
      FakeWorker.autoReply = false
      const client = createTinyAsrClient(handlers())
      const preparePromise = client.prepare('en')
      await vi.waitFor(() => {
        expect(workerAt(0).messages).toHaveLength(1)
      })
      const worker = workerAt(0)
      const staleHandler = worker.listener('message')

      client.dispose()
      expect(worker.terminated).toBe(true)
      expect(worker.terminateCalls).toBe(1)
      await expect(preparePromise).rejects.toThrow('disposed')

      client.dispose()
      expect(worker.terminateCalls).toBe(1)

      staleHandler?.({ data: { type: 'committed', words: ['witch'] } })
      expect(receivedWords).toEqual([])

      FakeWorker.autoReply = true
      await client.prepare('en')
      expect(FakeWorker.instances).toHaveLength(2)
      expect(workerAt(1).terminated).toBe(false)
    })
  })
})

describe('vendored TinyASR assets', () => {
  const assetsDir = resolve('public/tinyasr')

  it('ships the plain single-thread wasm runtime, v10 loader and worker', async () => {
    const wasm = Uint8Array.from(readFileSync(resolve(assetsDir, 'tinyasr.wasm')))
    expect(wasm.byteLength).toBeGreaterThan(500_000)
    expect(wasm.byteLength).toBeLessThan(2_000_000)
    expect(Array.from(wasm.subarray(0, 4))).toEqual([0x00, 0x61, 0x73, 0x6d])

    const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => 0 } })
    const version = instance.exports.tinyasr_version as () => number
    expect(version()).toBe(10)

    const workerSource = readFileSync(resolve(assetsDir, 'worker.js'), 'utf8')
    expect(workerSource).toContain('tinyasr_load')
    expect(workerSource).toContain('tinyasr_session_new')
    expect(workerSource).toContain('tinyasr_session_push')
    expect(workerSource).toMatch(/type:\s*'committed'/)
    expect(workerSource).not.toContain('SharedArrayBuffer')
    expect(workerSource).not.toContain('tinypar')
    expect(workerSource).not.toContain('tinylid')
    expect(workerSource).not.toContain('tinyasr_set_parallel_for')
  })

  it('ships the gzipped Silero VAD model', () => {
    const compressed = readFileSync(resolve(assetsDir, 'silero_vad.onnx.gz'))
    expect(compressed[0]).toBe(0x1f)
    expect(compressed[1]).toBe(0x8b)
    expect(compressed.byteLength).toBeGreaterThan(1_000_000)
    expect(gunzipSync(compressed).byteLength).toBeGreaterThan(1_000_000)
  })

  it('includes the Apache-2.0 license, attribution, and no language packs', () => {
    const license = readFileSync(resolve(assetsDir, 'LICENSE'), 'utf8')
    expect(license).toContain('Apache License')
    expect(license).toContain('Version 2.0, January 2004')

    const readme = readFileSync(resolve(assetsDir, 'README.md'), 'utf8')
    expect(readme).toContain('https://github.com/dkaraush/tinyasr')
    expect(readme).toContain('https://huggingface.co/TelegramMessenger/TinyASR')
    expect(readme).toMatch(/version 10|v10/i)
    expect(readme).toContain('Apache-2.0')

    const files = readdirSync(assetsDir)
    expect(files).toHaveLength(5)
    expect(files).toEqual(
      expect.arrayContaining([
        'LICENSE',
        'README.md',
        'silero_vad.onnx.gz',
        'tinyasr.wasm',
        'worker.js'
      ])
    )
  })
})
