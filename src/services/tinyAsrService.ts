import type { SupportedLocale } from '@/locales/types'

export const TINY_ASR_MODELS: Record<SupportedLocale, { file: string; lang: string }> = {
  en: { file: 'en-ru-uk.tzf.gz', lang: 'en' },
  es: { file: 'en-es-it-pt.tzf.gz', lang: 'es' },
  de: { file: 'fr-de.tzf.gz', lang: 'de' }
}

export const TINY_ASR_MODEL_BASE_URL =
  'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/'

export interface TinyAsrProgress {
  loadedBytes: number
  totalBytes: number | null
}

export interface TinyAsrClientHandlers {
  onWords: (words: readonly string[]) => void
  onError: (error: Error) => void
}

export interface TinyAsrClient {
  prepare(locale: SupportedLocale, onProgress?: (progress: TinyAsrProgress) => void): Promise<void>
  start(): Promise<void>
  pushAudio(samples: Float32Array): void
  stop(): Promise<void>
  dispose(): void
}

const WORKER_URL = '/tinyasr/worker.js'
const WASM_URL = '/tinyasr/tinyasr.wasm'
const VAD_URL = '/tinyasr/silero_vad.onnx.gz'
const DISPOSED_MESSAGE = 'TinyASR client disposed'

type WorkerResponseType = 'ready' | 'loaded' | 'started' | 'stopped'
type WorkerResponse =
  | { type: WorkerResponseType }
  | { type: 'committed'; words: string[] }
  | { type: 'error'; message: string }

interface PendingOperation {
  resolve: () => void
  reject: (error: Error) => void
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new Error(DISPOSED_MESSAGE)
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortReason(signal)
}

function parseContentLength(header: string | null): number | null {
  if (header === null) return null
  const parsed = Number(header)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

async function decompressIfGzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return buffer
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    }
  })
  const stream = source.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

async function fetchArrayBuffer(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  throwIfAborted(signal)
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`TinyASR asset request failed (${String(response.status)}): ${url}`)
  }
  const buffer = await response.arrayBuffer()
  throwIfAborted(signal)
  return buffer
}

async function downloadModel(
  locale: SupportedLocale,
  signal: AbortSignal,
  onProgress?: (progress: TinyAsrProgress) => void
): Promise<ArrayBuffer> {
  throwIfAborted(signal)
  const response = await fetch(TINY_ASR_MODEL_BASE_URL + TINY_ASR_MODELS[locale].file, { signal })
  if (!response.ok) {
    throw new Error(`TinyASR model download failed (${String(response.status)})`)
  }
  throwIfAborted(signal)
  const totalBytes = parseContentLength(response.headers.get('content-length'))
  onProgress?.({ loadedBytes: 0, totalBytes })
  if (!response.body) {
    const buffer = await response.arrayBuffer()
    throwIfAborted(signal)
    onProgress?.({ loadedBytes: buffer.byteLength, totalBytes })
    return buffer
  }
  const reader = response.body.getReader()
  const cancelReader = (): void => {
    void reader.cancel(abortReason(signal)).catch(() => undefined)
  }
  signal.addEventListener('abort', cancelReader, { once: true })
  try {
    const chunks: Uint8Array[] = []
    let loadedBytes = 0
    for (;;) {
      const { done, value } = await reader.read()
      throwIfAborted(signal)
      if (done) break
      chunks.push(value)
      loadedBytes += value.byteLength
      onProgress?.({ loadedBytes, totalBytes })
    }
    const combined = new Uint8Array(loadedBytes)
    let offset = 0
    for (const chunk of chunks) {
      combined.set(chunk, offset)
      offset += chunk.byteLength
    }
    return combined.buffer
  } finally {
    signal.removeEventListener('abort', cancelReader)
  }
}

export function isTinyAsrSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof fetch === 'function' &&
    typeof DecompressionStream !== 'undefined'
  )
}

export function createTinyAsrClient(handlers: TinyAsrClientHandlers): TinyAsrClient {
  let worker: Worker | null = null
  let workerReady = false
  let initPromise: Promise<Worker> | null = null
  let loadController: AbortController | null = null
  let preparedLocale: SupportedLocale | null = null
  let active = false
  let starting = false
  let stopPromise: Promise<void> | null = null
  const pending = new Map<WorkerResponseType, PendingOperation[]>()

  function rejectPending(error: Error): void {
    for (const queue of pending.values()) {
      for (const operation of queue) operation.reject(error)
    }
    pending.clear()
  }

  function resetWorker(error: Error = new Error(DISPOSED_MESSAGE)): void {
    const current = worker
    const controller = loadController
    worker = null
    loadController = null
    workerReady = false
    initPromise = null
    preparedLocale = null
    active = false
    starting = false
    stopPromise = null
    rejectPending(error)
    controller?.abort(error)
    current?.terminate()
  }

  function failWorker(error: Error): void {
    resetWorker(error)
    handlers.onError(error)
  }

  function waitFor(type: WorkerResponseType): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const queue = pending.get(type) ?? []
      queue.push({ resolve, reject })
      pending.set(type, queue)
    })
  }

  function handleMessage(source: Worker, data: unknown): void {
    if (source !== worker) return
    const message = data as WorkerResponse
    switch (message.type) {
      case 'ready':
      case 'loaded':
      case 'started':
      case 'stopped': {
        if (message.type === 'started') {
          starting = false
          active = true
        }
        if (message.type === 'stopped') {
          starting = false
          active = false
        }
        const queue = pending.get(message.type)
        const operation = queue?.shift()
        if (queue?.length === 0) pending.delete(message.type)
        operation?.resolve()
        break
      }
      case 'committed':
        handlers.onWords(message.words)
        break
      case 'error':
        failWorker(new Error(message.message))
        break
    }
  }

  function ensureWorker(signal: AbortSignal): Promise<Worker> {
    if (worker && workerReady) return Promise.resolve(worker)
    if (initPromise) return initPromise
    const current = new Worker(WORKER_URL)
    current.addEventListener('message', (event) => {
      handleMessage(current, event.data)
    })
    current.addEventListener('error', (event) => {
      if (current !== worker) return
      failWorker(new Error(event.message || 'TinyASR worker failed'))
    })
    current.addEventListener('messageerror', () => {
      if (current !== worker) return
      failWorker(new Error('TinyASR worker message failed'))
    })
    worker = current
    const init = (async () => {
      const [wasm, compressedVad] = await Promise.all([
        fetchArrayBuffer(WASM_URL, signal),
        fetchArrayBuffer(VAD_URL, signal)
      ])
      const vad = await decompressIfGzip(compressedVad)
      throwIfAborted(signal)
      if (worker !== current) throw new Error(DISPOSED_MESSAGE)
      const ready = waitFor('ready')
      current.postMessage({ type: 'init', wasm, vad }, [wasm, vad])
      await ready
      throwIfAborted(signal)
      if (worker !== current) throw new Error(DISPOSED_MESSAGE)
      workerReady = true
      return current
    })()
    const tracked = init.finally(() => {
      if (initPromise === tracked) initPromise = null
    })
    initPromise = tracked
    return tracked
  }

  async function prepare(
    locale: SupportedLocale,
    onProgress?: (progress: TinyAsrProgress) => void
  ): Promise<void> {
    if (preparedLocale === locale) return
    resetWorker()
    const controller = new AbortController()
    loadController = controller
    const { signal } = controller
    try {
      const current = await ensureWorker(signal)
      const payload = await downloadModel(locale, signal, onProgress)
      throwIfAborted(signal)
      const model = await decompressIfGzip(payload)
      throwIfAborted(signal)
      if (worker !== current) throw new Error(DISPOSED_MESSAGE)
      const loaded = waitFor('loaded')
      current.postMessage({ type: 'load', model }, [model])
      await loaded
      throwIfAborted(signal)
      if (worker !== current) throw new Error(DISPOSED_MESSAGE)
      preparedLocale = locale
    } catch (error) {
      const failure = asError(error)
      if (loadController === controller) resetWorker(failure)
      throw failure
    } finally {
      if (loadController === controller) loadController = null
    }
  }

  async function start(): Promise<void> {
    if (!worker || !workerReady || preparedLocale === null) {
      throw new Error('TinyASR model is not prepared')
    }
    const started = waitFor('started')
    starting = true
    worker.postMessage({ type: 'start', lang: TINY_ASR_MODELS[preparedLocale].lang }, [])
    await started
  }

  function pushAudio(samples: Float32Array): void {
    if (!active || !worker) return
    worker.postMessage({ type: 'audio', samples }, [samples.buffer as ArrayBuffer])
  }

  function stop(): Promise<void> {
    if (stopPromise) return stopPromise
    if (!worker || (!active && !starting)) {
      active = false
      starting = false
      return Promise.resolve()
    }
    active = false
    starting = false
    const stopped = waitFor('stopped')
    worker.postMessage({ type: 'stop' }, [])
    const pendingStop = stopped.finally(() => {
      if (stopPromise === pendingStop) stopPromise = null
    })
    stopPromise = pendingStop
    return pendingStop
  }

  function dispose(): void {
    resetWorker()
  }

  return { prepare, start, pushAudio, stop, dispose }
}
