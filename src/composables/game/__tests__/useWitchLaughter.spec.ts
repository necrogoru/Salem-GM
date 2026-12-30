import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useWitchLaughter, WITCH_LAUGH_COOLDOWN_MS, WITCH_VOICE_STORAGE_KEY } from '@/composables/game/useWitchLaughter'
import { setLocale } from '@/composables/game/useLocale'
import type { SupportedLocale } from '@/locales/types'
import type { MicrophoneCapture } from '@/services/microphoneService'
import type { TinyAsrClient, TinyAsrClientHandlers, TinyAsrProgress } from '@/services/tinyAsrService'
import { useGameStore } from '@/stores/gameStore'
import type { WitchVoiceExperiment } from '@/types/witchVoice'

const audioMocks = vi.hoisted(() => ({
  playSfx: vi.fn<(id: string) => (() => void) | undefined>()
}))

const asrMocks = vi.hoisted(() => ({
  isSupported: vi.fn<() => boolean>(() => true),
  createClient: vi.fn<(handlers: TinyAsrClientHandlers) => TinyAsrClient>()
}))

const micMocks = vi.hoisted(() => ({
  isSupported: vi.fn<() => boolean>(() => true),
  start: vi.fn<(onChunk: (samples: Float32Array) => void) => Promise<MicrophoneCapture>>()
}))

vi.mock('@/services/audioService', () => ({
  playSfx: audioMocks.playSfx
}))

vi.mock('@/services/tinyAsrService', () => ({
  isTinyAsrSupported: asrMocks.isSupported,
  createTinyAsrClient: asrMocks.createClient
}))

vi.mock('@/services/microphoneService', () => ({
  isMicrophoneSupported: micMocks.isSupported,
  startMicrophone: micMocks.start
}))

interface Deferred {
  promise: Promise<void>
  resolve: () => void
  reject: (error: Error) => void
}

function createDeferred(): Deferred {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

interface MicDeferred {
  promise: Promise<MicrophoneCapture>
  resolve: (capture: MicrophoneCapture) => void
  reject: (error: Error) => void
}

function createMicDeferred(): MicDeferred {
  let resolve!: (capture: MicrophoneCapture) => void
  let reject!: (error: Error) => void
  const promise = new Promise<MicrophoneCapture>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function lastOf<T>(items: readonly T[], label: string): T {
  const item = items[items.length - 1]
  if (!item) throw new Error(`Missing ${label}`)
  return item
}

class FakeClient implements TinyAsrClient {
  handlers: TinyAsrClientHandlers
  prepareCalls: { locale: SupportedLocale; onProgress?: (progress: TinyAsrProgress) => void }[] = []
  prepares: Deferred[] = []
  starts: Deferred[] = []
  prepare: TinyAsrClient['prepare']
  start: TinyAsrClient['start']
  stop = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  pushAudio = vi.fn<(samples: Float32Array) => void>()
  dispose = vi.fn<() => void>()

  constructor(handlers: TinyAsrClientHandlers) {
    this.handlers = handlers
    this.prepare = vi.fn<TinyAsrClient['prepare']>(
      (locale: SupportedLocale, onProgress?: (progress: TinyAsrProgress) => void) => {
        this.prepareCalls.push({ locale, onProgress })
        const next = createDeferred()
        this.prepares.push(next)
        return next.promise
      }
    )
    this.start = vi.fn<TinyAsrClient['start']>(() => {
      const next = createDeferred()
      this.starts.push(next)
      return next.promise
    })
  }

  lastPrepare(): Deferred {
    return lastOf(this.prepares, 'prepare call')
  }

  lastStart(): Deferred {
    return lastOf(this.starts, 'start call')
  }

  commitProgress(loadedBytes: number, totalBytes: number | null): void {
    const call = this.prepareCalls[this.prepareCalls.length - 1]
    call?.onProgress?.({ loadedBytes, totalBytes })
  }

  emitWords(words: readonly string[]): void {
    this.handlers.onWords(words)
  }

  emitError(message = 'worker failed'): void {
    this.handlers.onError(new Error(message))
  }
}

let clients: FakeClient[] = []
let activeWrappers = new Set<VueWrapper>()
let micCapture: { stop: Mock<() => void> } | null = null
let micChunk: ((samples: Float32Array) => void) | null = null
let random!: (value: number) => void

function lastClient(): FakeClient {
  return lastOf(clients, 'TinyASR client')
}

async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

function mountExperiment() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore(pinia)
  const muted = ref(false)
  let experiment: WitchVoiceExperiment | undefined
  const Host = defineComponent({
    setup() {
      experiment = useWitchLaughter(muted)
      return () => h('div')
    }
  })
  const wrapper = mount(Host, { global: { plugins: [pinia] } })
  if (!experiment) throw new Error('useWitchLaughter did not run')
  activeWrappers.add(wrapper)
  return { store, muted, experiment, wrapper }
}

function unmount(wrapper: VueWrapper): void {
  activeWrappers.delete(wrapper)
  wrapper.unmount()
}

async function startInDay(locale: SupportedLocale = 'en') {
  if (locale !== 'en') setLocale(locale)
  const harness = mountExperiment()
  harness.store.phase = 'day'
  harness.experiment.enabled.value = true
  await flush()
  const client = lastClient()
  expect(harness.experiment.status.value).toBe('loading')
  client.lastPrepare().resolve()
  await flush()
  expect(harness.experiment.status.value).toBe('starting')
  client.lastStart().resolve()
  await flush()
  expect(harness.experiment.status.value).toBe('listening')
  return { ...harness, client }
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  setLocale('en')
  random = (value) => randomSpy.mockReturnValue(value)
  const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)

  audioMocks.playSfx.mockReset()
  asrMocks.isSupported.mockReset().mockReturnValue(true)
  asrMocks.createClient.mockReset().mockImplementation((handlers) => {
    const client = new FakeClient(handlers)
    clients.push(client)
    return client
  })
  micMocks.isSupported.mockReset().mockReturnValue(true)
  micCapture = null
  micChunk = null
  micMocks.start.mockReset().mockImplementation((onChunk) => {
    micChunk = onChunk
    const capture = { stop: vi.fn<() => void>() }
    micCapture = capture
    return Promise.resolve(capture)
  })
  clients = []
  activeWrappers = new Set()
})

afterEach(() => {
  for (const wrapper of activeWrappers) {
    activeWrappers.delete(wrapper)
    wrapper.unmount()
  }
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('useWitchLaughter', () => {
  it('keeps the original timer off and the experiment off by default', async () => {
    const { experiment, store } = mountExperiment()
    await flush()
    expect(experiment.enabled.value).toBe(false)
    expect(experiment.status.value).toBe('off')
    expect(experiment.progress.value).toBeNull()
    expect(experiment.error.value).toBeNull()
    expect(asrMocks.createClient).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()

    store.phase = 'day'
    await flush()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('restores the persisted opt-in from storage', async () => {
    localStorage.setItem(WITCH_VOICE_STORAGE_KEY, 'true')
    const { experiment } = mountExperiment()
    await flush()
    expect(experiment.enabled.value).toBe(true)
    expect(experiment.status.value).toBe('loading')
    expect(lastClient().prepareCalls[0]?.locale).toBe('en')
  })

  it('treats a stored false value as off', async () => {
    localStorage.setItem(WITCH_VOICE_STORAGE_KEY, 'false')
    const { experiment } = mountExperiment()
    await flush()
    expect(experiment.enabled.value).toBe(false)
    expect(experiment.status.value).toBe('off')
    expect(clients).toHaveLength(0)
  })

  it('prepares the current locale on enable without starting the microphone outside Day', async () => {
    const { experiment } = mountExperiment()
    experiment.enabled.value = true
    await flush()
    expect(localStorage.getItem(WITCH_VOICE_STORAGE_KEY)).toBe('true')
    expect(experiment.status.value).toBe('loading')
    expect(experiment.progress.value).toBe(0)
    expect(experiment.error.value).toBeNull()
    const client = lastClient()
    expect(client.prepareCalls[0]?.locale).toBe('en')
    expect(client.start).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()

    client.commitProgress(25, 100)
    expect(experiment.progress.value).toBe(0.25)
    client.commitProgress(150, 100)
    expect(experiment.progress.value).toBe(1)
    client.commitProgress(10, null)
    expect(experiment.progress.value).toBeNull()
    client.commitProgress(25, 100)
    client.lastPrepare().resolve()
    await flush()
    expect(experiment.progress.value).toBeNull()
    expect(experiment.status.value).toBe('ready')
    expect(client.start).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
  })

  it.each([
    [0, 3],
    [0.25, 4],
    [0.5, 5],
    [0.75, 6],
    [1, 6]
  ])('draws target %i -> %i', async (value, expected) => {
    random(value)
    const { experiment } = mountExperiment()
    experiment.enabled.value = true
    await flush()
    expect(experiment.target.value).toBe(expected)
  })

  it('maps the display word and prepared pack to the UI locale', async () => {
    const { experiment } = mountExperiment()
    expect(experiment.word.value).toBe('witch')
    setLocale('es')
    await flush()
    expect(experiment.word.value).toBe('bruja')
    setLocale('de')
    await flush()
    expect(experiment.word.value).toBe('Hexe')
    expect(clients).toHaveLength(0)
    expect(experiment.status.value).toBe('off')
  })

  it.each([
    ['en', ['WITCH,', 'witch', 'witches'], ['which', 'bruja']],
    ['es', ['¡Brujas!', 'bruja', 'BRUJAS'], ['witch', 'hexen']],
    ['de', ['Hexen.', 'hexe', 'HEXEN'], ['witch', 'brujas']]
  ] as const)('counts only exact committed words for %s', async (locale, hits, misses) => {
    const { experiment, client } = await startInDay(locale)
    for (const token of misses) client.emitWords([token])
    for (const token of ['which', 'witchcraft']) client.emitWords([token])
    client.emitWords([])
    expect(experiment.heard.value).toBe(0)

    client.emitWords([hits[0]])
    expect(experiment.heard.value).toBe(1)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    client.emitWords([hits[1]])
    expect(experiment.heard.value).toBe(2)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    client.emitWords([hits[2]])
    expect(experiment.heard.value).toBe(3)
    expect(experiment.status.value).toBe('cooldown')
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()
  })

  it('ignores hostile transcript tokens and stores only boolean preferences', async () => {
    const { experiment, client } = await startInDay()
    client.emitWords(['<img src=x onerror=alert(1)>', 'witch<script>', 'which'])
    expect(experiment.heard.value).toBe(0)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()

    experiment.enabled.value = false
    await flush()
    expect(localStorage.getItem(WITCH_VOICE_STORAGE_KEY)).toBe('false')
    experiment.enabled.value = true
    await flush()
    expect(localStorage.getItem(WITCH_VOICE_STORAGE_KEY)).toBe('true')
    for (const value of Object.values(localStorage)) {
      expect(value).not.toContain('script')
    }
  })

  it('forwards microphone chunks only while listening and triggers at target', async () => {
    const { experiment, client } = await startInDay()
    const chunk = new Float32Array(640)
    micChunk?.(chunk)
    expect(client.pushAudio).toHaveBeenCalledExactlyOnceWith(chunk)

    client.emitWords(['witch'])
    client.emitWords(['witches'])
    expect(experiment.heard.value).toBe(2)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()

    client.emitWords(['WITCH,'])
    expect(experiment.heard.value).toBe(3)
    expect(experiment.status.value).toBe('cooldown')
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()

    client.emitWords(['witch'])
    micChunk?.(new Float32Array(640))
    expect(experiment.heard.value).toBe(3)
    expect(client.pushAudio).toHaveBeenCalledTimes(1)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)
  })

  it('counts up to a target of 6', async () => {
    random(0.75)
    const { experiment, client } = await startInDay()
    expect(experiment.target.value).toBe(6)
    for (let index = 0; index < 5; index++) client.emitWords(['witch'])
    expect(experiment.heard.value).toBe(5)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    client.emitWords(['witches'])
    expect(experiment.heard.value).toBe(6)
    expect(experiment.status.value).toBe('cooldown')
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('redraws a fresh target and restarts listening after the 5500 ms cooldown', async () => {
    expect(WITCH_LAUGH_COOLDOWN_MS).toBe(5_500)
    const { experiment, client } = await startInDay()
    for (let index = 0; index < 3; index++) client.emitWords(['witch'])
    expect(experiment.status.value).toBe('cooldown')
    expect(experiment.target.value).toBe(3)

    random(0.5)
    await vi.advanceTimersByTimeAsync(WITCH_LAUGH_COOLDOWN_MS - 1)
    await flush()
    expect(experiment.status.value).toBe('cooldown')
    expect(client.starts).toHaveLength(1)
    expect(micMocks.start).toHaveBeenCalledTimes(1)
    expect(experiment.target.value).toBe(3)

    await vi.advanceTimersByTimeAsync(1)
    await flush()
    expect(experiment.heard.value).toBe(0)
    expect(experiment.target.value).toBe(5)
    expect(experiment.status.value).toBe('starting')
    expect(client.starts).toHaveLength(2)
    client.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('listening')
    expect(micMocks.start).toHaveBeenCalledTimes(2)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('mutes and resumes the same cycle without running the fallback timer', async () => {
    const { experiment, client, muted } = await startInDay()
    const chunk = new Float32Array(640)
    client.emitWords(['witch'])
    expect(experiment.heard.value).toBe(1)
    expect(experiment.target.value).toBe(3)

    muted.value = true
    await flush()
    expect(experiment.status.value).toBe('paused')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()
    expect(experiment.heard.value).toBe(1)
    expect(experiment.target.value).toBe(3)
    micChunk?.(chunk)
    expect(client.pushAudio).not.toHaveBeenCalled()

    audioMocks.playSfx.mockClear()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()

    muted.value = false
    await flush()
    expect(experiment.status.value).toBe('starting')
    expect(client.starts).toHaveLength(2)
    client.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('listening')
    expect(experiment.heard.value).toBe(1)
    expect(experiment.target.value).toBe(3)
    client.emitWords(['witch'])
    expect(experiment.heard.value).toBe(2)
    client.emitWords(['witch'])
    expect(experiment.heard.value).toBe(3)
    expect(experiment.status.value).toBe('cooldown')
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('cancels the cooldown when muted and starts a fresh cycle on unmute', async () => {
    const { experiment, client, muted } = await startInDay()
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    for (let index = 0; index < 3; index++) client.emitWords(['witch'])
    expect(experiment.status.value).toBe('cooldown')

    muted.value = true
    await flush()
    expect(experiment.status.value).toBe('paused')
    expect(stopLaugh).toHaveBeenCalled()
    expect(experiment.heard.value).toBe(0)
    await vi.advanceTimersByTimeAsync(WITCH_LAUGH_COOLDOWN_MS)
    await flush()
    expect(client.starts).toHaveLength(1)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)

    muted.value = false
    await flush()
    expect(experiment.status.value).toBe('starting')
    expect(client.starts).toHaveLength(2)
    expect(experiment.heard.value).toBe(0)
  })

  it('cancels the cooldown when leaving Day without restarting', async () => {
    const { experiment, client, store } = await startInDay()
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    for (let index = 0; index < 3; index++) client.emitWords(['witch'])
    expect(experiment.status.value).toBe('cooldown')

    store.phase = 'night-witches'
    await flush()
    expect(experiment.status.value).toBe('ready')
    expect(stopLaugh).toHaveBeenCalled()
    expect(experiment.heard.value).toBe(0)
    await vi.advanceTimersByTimeAsync(600_000)
    await flush()
    expect(client.starts).toHaveLength(1)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)
  })

  it('reuses the prepared model on the next Day with a fresh cycle', async () => {
    const { experiment, client, store } = await startInDay()
    client.emitWords(['witch'])
    expect(experiment.heard.value).toBe(1)

    store.phase = 'night-witches'
    await flush()
    expect(experiment.status.value).toBe('ready')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()

    random(0.75)
    store.phase = 'day'
    await flush()
    expect(experiment.status.value).toBe('starting')
    expect(experiment.heard.value).toBe(0)
    expect(experiment.target.value).toBe(6)
    expect(clients).toHaveLength(1)
    expect(client.prepareCalls).toHaveLength(1)
    expect(client.starts).toHaveLength(2)
    client.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('listening')
  })

  it('releases the microphone and worker when disabled while listening', async () => {
    const { experiment, client } = await startInDay()
    experiment.enabled.value = false
    await flush()
    expect(experiment.status.value).toBe('off')
    expect(experiment.error.value).toBeNull()
    expect(experiment.progress.value).toBeNull()
    expect(localStorage.getItem(WITCH_VOICE_STORAGE_KEY)).toBe('false')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()
    expect(client.dispose).toHaveBeenCalled()
  })

  it('stops the laugh, cancels cooldown and restores the timer when disabled', async () => {
    const { experiment, client } = await startInDay()
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    for (let index = 0; index < 3; index++) client.emitWords(['witch'])
    expect(experiment.status.value).toBe('cooldown')

    experiment.enabled.value = false
    await flush()
    expect(experiment.status.value).toBe('off')
    expect(experiment.heard.value).toBe(0)
    expect(stopLaugh).toHaveBeenCalled()
    expect(client.dispose).toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(WITCH_LAUGH_COOLDOWN_MS)
    await flush()
    expect(client.starts).toHaveLength(1)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)

    audioMocks.playSfx.mockClear()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('cleans up on unmount without late callbacks or timers', async () => {
    const { experiment, client, wrapper } = await startInDay()
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    for (let index = 0; index < 3; index++) client.emitWords(['witch'])
    expect(experiment.status.value).toBe('cooldown')

    unmount(wrapper)
    expect(stopLaugh).toHaveBeenCalled()
    expect(client.stop).toHaveBeenCalled()
    expect(client.dispose).toHaveBeenCalled()
    client.emitWords(['witch'])
    client.emitError('late failure')
    await vi.advanceTimersByTimeAsync(600_000)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)
    expect(client.starts).toHaveLength(1)
  })

  it('ignores preparation resolving after disable or unmount', async () => {
    const disabled = mountExperiment()
    disabled.experiment.enabled.value = true
    await flush()
    const disabledClient = lastClient()
    disabled.experiment.enabled.value = false
    await flush()
    disabledClient.lastPrepare().resolve()
    await flush()
    expect(disabled.experiment.status.value).toBe('off')
    expect(disabledClient.start).not.toHaveBeenCalled()
    expect(disabledClient.dispose).toHaveBeenCalled()

    const unmounted = mountExperiment()
    unmounted.experiment.enabled.value = true
    await flush()
    const unmountedClient = lastClient()
    unmount(unmounted.wrapper)
    expect(unmountedClient.dispose).toHaveBeenCalled()
    unmountedClient.lastPrepare().resolve()
    await flush()
    expect(unmountedClient.start).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()
  })

  it('ignores start completion after muting during startup', async () => {
    const { store, muted, experiment } = mountExperiment()
    store.phase = 'day'
    experiment.enabled.value = true
    await flush()
    const client = lastClient()
    client.lastPrepare().resolve()
    await flush()
    expect(experiment.status.value).toBe('starting')

    muted.value = true
    await flush()
    expect(experiment.status.value).toBe('paused')
    client.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('paused')
    expect(micMocks.start).not.toHaveBeenCalled()
  })

  it('stops a microphone capture that resolves after muting', async () => {
    const pendingMic = createMicDeferred()
    const capture = { stop: vi.fn<() => void>() }
    micMocks.start.mockImplementationOnce(() => pendingMic.promise)
    const { store, muted, experiment } = mountExperiment()
    store.phase = 'day'
    experiment.enabled.value = true
    await flush()
    const client = lastClient()
    client.lastPrepare().resolve()
    await flush()
    client.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('starting')

    muted.value = true
    await flush()
    expect(experiment.status.value).toBe('paused')
    pendingMic.resolve(capture)
    await flush()
    expect(capture.stop).toHaveBeenCalled()
    expect(experiment.status.value).toBe('paused')
    expect(client.stop).toHaveBeenCalled()
  })

  it.each([
    [false, true],
    [true, false]
  ])('falls back to the timer when support is missing', async (asrSupported, micSupported) => {
    asrMocks.isSupported.mockReturnValue(asrSupported)
    micMocks.isSupported.mockReturnValue(micSupported)
    const { store, experiment } = mountExperiment()
    store.phase = 'day'
    experiment.enabled.value = true
    await flush()
    expect(experiment.status.value).toBe('fallback')
    expect(experiment.error.value).toBe('unsupported')
    expect(experiment.progress.value).toBeNull()
    expect(asrMocks.createClient).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(119_999)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')

    asrMocks.isSupported.mockReturnValue(true)
    micMocks.isSupported.mockReturnValue(true)
    experiment.enabled.value = false
    await flush()
    expect(experiment.status.value).toBe('off')
    expect(experiment.error.value).toBeNull()
    experiment.enabled.value = true
    await flush()
    expect(experiment.error.value).toBeNull()
    expect(experiment.status.value).toBe('loading')
    expect(lastClient().prepareCalls[0]?.locale).toBe('en')
  })

  it('falls back with a model error on prepare failure and retries after toggling', async () => {
    const { store, experiment } = mountExperiment()
    store.phase = 'day'
    experiment.enabled.value = true
    await flush()
    const client = lastClient()
    client.lastPrepare().reject(new Error('fetch exploded secret'))

    await flush()
    expect(experiment.status.value).toBe('fallback')
    expect(experiment.error.value).toBe('model')
    expect(experiment.progress.value).toBeNull()
    expect(client.dispose).toHaveBeenCalled()
    expect(client.start).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(120_000)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')

    experiment.enabled.value = false
    await flush()
    expect(experiment.status.value).toBe('off')
    expect(experiment.error.value).toBeNull()
    experiment.enabled.value = true
    await flush()
    expect(experiment.status.value).toBe('loading')
    expect(experiment.error.value).toBeNull()
    expect(lastClient()).not.toBe(client)
    expect(lastClient().prepareCalls[0]?.locale).toBe('en')
  })

  it('falls back with a microphone error and keeps the timer active', async () => {
    const { store, experiment } = mountExperiment()
    store.phase = 'day'
    experiment.enabled.value = true
    await flush()
    const client = lastClient()
    client.lastPrepare().resolve()
    await flush()
    micMocks.start.mockRejectedValueOnce(new Error('NotAllowedError secret'))
    client.lastStart().resolve()
    await flush()

    expect(experiment.status.value).toBe('fallback')
    expect(experiment.error.value).toBe('microphone')
    expect(client.stop).toHaveBeenCalled()
    expect(client.dispose).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(119_999)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('falls back with a model error on worker failure while listening', async () => {
    const { experiment, client } = await startInDay()
    client.emitError('raw worker secret')
    await flush()
    expect(experiment.status.value).toBe('fallback')
    expect(experiment.error.value).toBe('model')
    expect(micCapture?.stop).toHaveBeenCalled()
    expect(client.dispose).toHaveBeenCalled()

    audioMocks.playSfx.mockClear()
    await vi.advanceTimersByTimeAsync(119_999)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')
  })

  it('disposes the old worker and prepares the mapped pack on locale switch', async () => {
    const { experiment, client: oldClient } = await startInDay()
    oldClient.emitWords(['witch'])
    expect(experiment.heard.value).toBe(1)
    expect(experiment.word.value).toBe('witch')

    random(0.75)
    setLocale('es')
    await flush()
    expect(experiment.word.value).toBe('bruja')
    expect(experiment.heard.value).toBe(0)
    expect(experiment.target.value).toBe(6)
    expect(experiment.status.value).toBe('loading')
    expect(experiment.progress.value).toBe(0)
    expect(experiment.error.value).toBeNull()
    expect(oldClient.stop).toHaveBeenCalled()
    expect(oldClient.dispose).toHaveBeenCalled()
    const newClient = lastClient()
    expect(newClient).not.toBe(oldClient)
    expect(newClient.prepareCalls).toHaveLength(1)
    expect(newClient.prepareCalls[0]?.locale).toBe('es')

    oldClient.emitWords(['bruja'])
    expect(experiment.heard.value).toBe(0)
    newClient.commitProgress(10, 40)
    expect(experiment.progress.value).toBe(0.25)
    newClient.lastPrepare().resolve()
    await flush()
    expect(experiment.progress.value).toBeNull()
    expect(experiment.status.value).toBe('starting')
    newClient.lastStart().resolve()
    await flush()
    expect(experiment.status.value).toBe('listening')
    newClient.emitWords(['witch'])
    expect(experiment.heard.value).toBe(0)
    newClient.emitWords(['¡Brujas!'])
    expect(experiment.heard.value).toBe(1)

    setLocale('de')
    await flush()
    expect(experiment.word.value).toBe('Hexe')
    expect(newClient.dispose).toHaveBeenCalled()
    expect(lastClient().prepareCalls[0]?.locale).toBe('de')
  })

  it('ignores an old prepare resolving after a locale switch', async () => {
    const { experiment } = mountExperiment()
    experiment.enabled.value = true
    await flush()
    const first = lastClient()
    setLocale('de')
    await flush()
    expect(first.dispose).toHaveBeenCalled()
    const second = lastClient()
    expect(second).not.toBe(first)
    expect(second.prepareCalls[0]?.locale).toBe('de')

    first.lastPrepare().resolve()
    await flush()
    expect(experiment.status.value).toBe('loading')
    expect(second.start).not.toHaveBeenCalled()

    second.lastPrepare().resolve()
    await flush()
    expect(experiment.status.value).toBe('ready')
  })
})
