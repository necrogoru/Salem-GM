import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { usePwaUpdate, type PwaUpdate } from '@/composables/game/usePwaUpdate'

const pwaMocks = vi.hoisted(() => ({
  registerPwa: vi.fn<() => Promise<ServiceWorkerRegistration | undefined>>(),
  reloadPwaPage: vi.fn<() => void>()
}))

vi.mock('@/services/pwaService', () => ({
  registerPwa: pwaMocks.registerPwa,
  reloadPwaPage: pwaMocks.reloadPwaPage
}))

type Listener = () => void
type WorkerState = 'installed' | 'installing' | 'activating' | 'activated' | 'redundant'

interface ListenerTarget {
  addEventListener: (type: string, listener: Listener) => void
  removeEventListener: (type: string, listener: Listener) => void
  emit: (type: string) => void
  listenerCount: (type: string) => number
}

function createEventTarget(): ListenerTarget {
  const listeners = new Map<string, Set<Listener>>()
  return {
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set<Listener>()
      listeners.set(type, set)
      set.add(listener)
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener)
    },
    emit: (type) => {
      for (const listener of listeners.get(type) ?? []) listener()
    },
    listenerCount: (type) => listeners.get(type)?.size ?? 0
  }
}

interface FakeWorker extends ListenerTarget {
  state: WorkerState
  postMessage: Mock<(message: unknown, transfer?: unknown[]) => void>
  setState: (next: WorkerState) => void
}

function createWorker(state: WorkerState = 'installed'): FakeWorker {
  const target = createEventTarget()
  const worker: FakeWorker = {
    state,
    postMessage: vi.fn<(message: unknown, transfer?: unknown[]) => void>(),
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    emit: target.emit,
    listenerCount: target.listenerCount,
    setState: (next) => {
      worker.state = next
      target.emit('statechange')
    }
  }
  return worker
}

interface FakeRegistration extends ListenerTarget {
  waiting: FakeWorker | null
  installing: FakeWorker | null
  update: Mock<() => Promise<void>>
}

function createRegistration(
  options: {
    waiting?: FakeWorker | null
    installing?: FakeWorker | null
  } = {}
): FakeRegistration {
  const target = createEventTarget()
  return {
    waiting: options.waiting ?? null,
    installing: options.installing ?? null,
    update: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    emit: target.emit,
    listenerCount: target.listenerCount
  }
}

interface FakeContainer extends ListenerTarget {
  controller: FakeWorker | null
}

function createContainer(controlled: boolean): FakeContainer {
  const target = createEventTarget()
  return {
    controller: controlled ? createWorker('activated') : null,
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    emit: target.emit,
    listenerCount: target.listenerCount
  }
}

function setupPwa(
  options: {
    controlled?: boolean
    waiting?: FakeWorker | null
    installing?: FakeWorker | null
  } = {}
): { container: FakeContainer; registration: FakeRegistration } {
  const container = createContainer(options.controlled ?? true)
  const registration = createRegistration({
    waiting: options.waiting,
    installing: options.installing
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: container
  })
  pwaMocks.registerPwa.mockResolvedValue(registration as unknown as ServiceWorkerRegistration)
  return { container, registration }
}

function mountUpdate(canRefresh: () => boolean): { wrapper: VueWrapper; update: PwaUpdate } {
  let update!: PwaUpdate
  const wrapper = mount(
    defineComponent({
      setup() {
        update = usePwaUpdate(canRefresh)
        return () => null
      }
    })
  )
  return { wrapper, update }
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state
  })
}

function spyReload() {
  return pwaMocks.reloadPwaPage
}

describe('usePwaUpdate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pwaMocks.registerPwa.mockResolvedValue(undefined)
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker')
    Reflect.deleteProperty(document, 'visibilityState')
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('stays quiet when service workers are unsupported or registration fails', async () => {
    const go = spyReload()
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    expect(pwaMocks.registerPwa).not.toHaveBeenCalled()
    expect(update.updateAvailable.value).toBe(false)
    wrapper.unmount()

    setupPwa()
    pwaMocks.registerPwa.mockResolvedValue(undefined)
    const second = mountUpdate(() => true)
    await flushPromises()
    expect(second.update.updateAvailable.value).toBe(false)
    expect(second.update.isApplying.value).toBe(false)
    second.wrapper.unmount()

    pwaMocks.registerPwa.mockRejectedValueOnce(new Error('denied'))
    const third = mountUpdate(() => true)
    await flushPromises()
    expect(third.update.updateAvailable.value).toBe(false)
    expect(third.update.isApplying.value).toBe(false)
    expect(go).not.toHaveBeenCalled()
    third.wrapper.unmount()
  })

  it('does not surface an update for a first install or its claim', async () => {
    const go = spyReload()
    const installing = createWorker('installing')
    const { container } = setupPwa({ controlled: false, installing })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    installing.setState('installed')
    expect(update.updateAvailable.value).toBe(false)

    container.emit('controllerchange')
    container.controller = installing
    container.emit('controllerchange')
    installing.setState('activated')
    expect(update.updateAvailable.value).toBe(false)
    expect(go).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('surfaces an already-waiting worker without reloading', async () => {
    const go = spyReload()
    const waiting = createWorker('installed')
    setupPwa({ waiting })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    expect(update.updateAvailable.value).toBe(true)
    expect(update.isApplying.value).toBe(false)
    expect(go).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('surfaces a newly installed update when a controller already exists', async () => {
    const go = spyReload()
    const installing = createWorker('installing')
    const { registration } = setupPwa()
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    expect(update.updateAvailable.value).toBe(false)
    registration.installing = installing
    registration.emit('updatefound')
    installing.setState('installed')

    expect(update.updateAvailable.value).toBe(true)
    expect(go).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('checks on foreground and keeps the last usable state when a check rejects', async () => {
    const go = spyReload()
    const { registration } = setupPwa({ controlled: true })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()
    expect(update.updateAvailable.value).toBe(false)

    registration.update.mockRejectedValueOnce(new Error('offline'))
    setVisibility('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(registration.update).toHaveBeenCalledTimes(1)
    expect(update.updateAvailable.value).toBe(false)
    expect(go).not.toHaveBeenCalled()

    registration.waiting = createWorker('installed')
    setVisibility('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(registration.update).toHaveBeenCalledTimes(2)
    expect(update.updateAvailable.value).toBe(true)

    registration.update.mockRejectedValueOnce(new Error('still offline'))
    setVisibility('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(registration.update).toHaveBeenCalledTimes(3)
    expect(update.updateAvailable.value).toBe(true)
    expect(go).not.toHaveBeenCalled()

    setVisibility('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(registration.update).toHaveBeenCalledTimes(3)
    wrapper.unmount()
  })

  it('reloads once only after an explicit apply while safe', async () => {
    const go = spyReload()
    const waiting = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    let safe = true
    const { wrapper, update } = mountUpdate(() => safe)
    await flushPromises()

    safe = false
    update.applyUpdate()
    expect(waiting.postMessage).not.toHaveBeenCalled()
    expect(go).not.toHaveBeenCalled()

    safe = true
    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'SKIP_WAITING' }, [])
    expect(update.isApplying.value).toBe(true)
    expect(go).not.toHaveBeenCalled()

    registration.waiting = null
    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).toHaveBeenCalledOnce()

    update.applyUpdate()
    container.emit('controllerchange')
    expect(go).toHaveBeenCalledTimes(1)
    expect(waiting.postMessage).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('keeps a pending waiting worker when another installing worker fails', async () => {
    const go = spyReload()
    const waiting = createWorker('installed')
    const installing = createWorker('installing')
    const { container, registration } = setupPwa({ waiting, installing })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'SKIP_WAITING' }, [])
    expect(update.isApplying.value).toBe(true)

    installing.setState('redundant')
    expect(update.isApplying.value).toBe(true)
    expect(update.updateAvailable.value).toBe(true)
    expect(go).not.toHaveBeenCalled()

    registration.waiting = null
    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('does not let an unrelated controller fulfill a pending waiting worker', async () => {
    const go = spyReload()
    const waiting = createWorker('installed')
    const unrelated = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledTimes(1)

    registration.waiting = null
    container.controller = unrelated
    unrelated.setState('activated')
    container.emit('controllerchange')
    expect(go).not.toHaveBeenCalled()
    expect(update.updateAvailable.value).toBe(true)
    expect(update.isApplying.value).toBe(false)

    update.applyUpdate()
    expect(go).toHaveBeenCalledOnce()

    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('cancels pending apply only when its waiting worker becomes redundant', async () => {
    vi.useFakeTimers()
    const go = spyReload()
    const waiting = createWorker('installed')
    const installing = createWorker('installing')
    const { container, registration } = setupPwa({ waiting, installing })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    update.applyUpdate()
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)

    installing.setState('redundant')
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)

    registration.waiting = null
    waiting.setState('redundant')
    expect(update.isApplying.value).toBe(false)
    expect(update.updateAvailable.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    container.controller = waiting
    container.emit('controllerchange')
    expect(go).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('never reloads for another tab activation, then reloads on explicit safe apply with no waiting worker', async () => {
    const go = spyReload()
    const { container } = setupPwa({ controlled: true })
    let safe = false
    const { wrapper, update } = mountUpdate(() => safe)
    await flushPromises()
    expect(update.updateAvailable.value).toBe(false)

    const external = createWorker('installed')
    container.controller = external
    external.setState('activated')
    container.emit('controllerchange')
    expect(update.updateAvailable.value).toBe(true)
    expect(update.isApplying.value).toBe(false)
    expect(go).not.toHaveBeenCalled()

    safe = true
    expect(go).not.toHaveBeenCalled()

    update.applyUpdate()
    expect(go).toHaveBeenCalledOnce()
    update.applyUpdate()
    expect(go).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('keeps an accepted update applicable when play starts before controllerchange', async () => {
    const go = spyReload()
    const waiting = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    let safe = true
    const { wrapper, update } = mountUpdate(() => safe)
    await flushPromises()

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' }, [])

    safe = false
    registration.waiting = null
    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).not.toHaveBeenCalled()
    expect(update.isApplying.value).toBe(false)
    expect(update.updateAvailable.value).toBe(true)

    safe = true
    expect(go).not.toHaveBeenCalled()
    update.applyUpdate()
    expect(go).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('allows retry after a failed post and resets busy and timer', async () => {
    vi.useFakeTimers()
    const go = spyReload()
    const waiting = createWorker('installed')
    setupPwa({ waiting })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    waiting.postMessage.mockImplementationOnce(() => {
      throw new Error('worker gone')
    })
    update.applyUpdate()
    expect(update.isApplying.value).toBe(false)
    expect(update.updateAvailable.value).toBe(true)
    expect(vi.getTimerCount()).toBe(0)

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledTimes(2)
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(go).not.toHaveBeenCalled()
  })

  it('times out a stalled apply and restores retry on the same waiting worker', async () => {
    vi.useFakeTimers()
    const go = spyReload()
    const waiting = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledTimes(1)
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)

    await vi.advanceTimersByTimeAsync(4999)
    expect(update.isApplying.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(update.isApplying.value).toBe(false)
    expect(update.updateAvailable.value).toBe(true)
    expect(go).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)

    update.applyUpdate()
    expect(waiting.postMessage).toHaveBeenCalledTimes(2)
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)

    registration.waiting = null
    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(go).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('does not reload later without live intent after a timed-out apply', async () => {
    vi.useFakeTimers()
    const go = spyReload()
    const waiting = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()

    update.applyUpdate()
    await vi.advanceTimersByTimeAsync(5000)
    expect(update.isApplying.value).toBe(false)
    expect(update.updateAvailable.value).toBe(true)
    expect(go).not.toHaveBeenCalled()

    registration.waiting = null
    container.controller = waiting
    waiting.setState('activated')
    container.emit('controllerchange')
    expect(go).not.toHaveBeenCalled()
    expect(update.updateAvailable.value).toBe(true)
    expect(update.isApplying.value).toBe(false)

    update.applyUpdate()
    expect(go).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('clears pending activation and releases listeners on unmount', async () => {
    vi.useFakeTimers()
    const go = spyReload()
    const waiting = createWorker('installed')
    const { container, registration } = setupPwa({ waiting })
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const { wrapper, update } = mountUpdate(() => true)
    await flushPromises()
    expect(add.mock.calls.filter(([type]) => type === 'visibilitychange')).toHaveLength(1)

    update.applyUpdate()
    expect(update.isApplying.value).toBe(true)
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()

    expect(update.isApplying.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(container.listenerCount('controllerchange')).toBe(0)
    expect(registration.listenerCount('updatefound')).toBe(0)
    expect(waiting.listenerCount('statechange')).toBe(0)
    expect(remove.mock.calls.filter(([type]) => type === 'visibilitychange')).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(go).not.toHaveBeenCalled()
    expect(waiting.postMessage).toHaveBeenCalledTimes(1)
  })
})
