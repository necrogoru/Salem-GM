import { onMounted, onScopeDispose, ref, type Ref } from 'vue'
import { registerPwa, reloadPwaPage } from '@/services/pwaService'

export interface PwaUpdate {
  updateAvailable: Ref<boolean>
  isApplying: Ref<boolean>
  applyUpdate: () => void
}

const SKIP_WAITING_MESSAGE = { type: 'SKIP_WAITING' } as const
const ACTIVATION_TIMEOUT_MS = 5000

export function usePwaUpdate(canRefresh: () => boolean): PwaUpdate {
  const updateAvailable = ref(false)
  const isApplying = ref(false)

  let registration: ServiceWorkerRegistration | undefined
  let container: ServiceWorkerContainer | undefined
  let hadController = false
  let controllerChanged = false
  let pendingWorker: ServiceWorker | null = null
  let activationTimer: number | undefined
  let reloaded = false
  let disposed = false
  let attached = false
  const workerListeners = new Map<ServiceWorker, () => void>()

  function reloadOnce(): void {
    if (reloaded) return
    reloaded = true
    reloadPwaPage()
  }

  function detachWorker(worker: ServiceWorker): void {
    const listener = workerListeners.get(worker)
    if (!listener) return
    worker.removeEventListener('statechange', listener)
    workerListeners.delete(worker)
  }

  function syncWaiting(): void {
    if (registration?.waiting) updateAvailable.value = true
    else if (!controllerChanged) updateAvailable.value = false
  }

  function clearPendingAttempt(): void {
    if (activationTimer !== undefined) {
      window.clearTimeout(activationTimer)
      activationTimer = undefined
    }
    pendingWorker = null
    isApplying.value = false
  }

  function startActivationTimeout(worker: ServiceWorker): void {
    if (activationTimer !== undefined) window.clearTimeout(activationTimer)
    activationTimer = window.setTimeout(() => {
      activationTimer = undefined
      if (pendingWorker !== worker) return
      pendingWorker = null
      isApplying.value = false
      syncWaiting()
    }, ACTIVATION_TIMEOUT_MS)
  }

  function watchWorker(worker: ServiceWorker | null): void {
    if (!worker || workerListeners.has(worker)) return
    const onStateChange = (): void => {
      if (worker.state === 'installed' && hadController) {
        updateAvailable.value = true
      }
      if (worker.state === 'redundant') {
        detachWorker(worker)
        if (pendingWorker === worker) {
          clearPendingAttempt()
          syncWaiting()
        }
      } else if (worker.state === 'activated') {
        detachWorker(worker)
      }
    }
    workerListeners.set(worker, onStateChange)
    worker.addEventListener('statechange', onStateChange)
    onStateChange()
  }

  function handleUpdateFound(): void {
    watchWorker(registration?.installing ?? null)
  }

  function handleControllerChange(): void {
    const controller = container?.controller ?? null
    if (!controller) return
    if (!hadController) {
      hadController = true
      if (pendingWorker === controller) {
        clearPendingAttempt()
        controllerChanged = true
        if (canRefresh()) {
          isApplying.value = true
          reloadOnce()
        } else {
          updateAvailable.value = true
        }
      }
      return
    }
    if (pendingWorker) {
      if (controller === pendingWorker) {
        clearPendingAttempt()
        controllerChanged = true
        if (canRefresh()) {
          isApplying.value = true
          reloadOnce()
          return
        }
        updateAvailable.value = true
        return
      }
      controllerChanged = true
      updateAvailable.value = true
      isApplying.value = false
      return
    }
    controllerChanged = true
    isApplying.value = false
    updateAvailable.value = true
  }

  function checkForUpdate(): void {
    if (!registration) return
    void registration
      .update()
      .then(() => {
        if (!disposed && registration?.waiting) updateAvailable.value = true
      })
      .catch(() => undefined)
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') checkForUpdate()
  }

  function applyUpdate(): void {
    if (disposed || reloaded || isApplying.value || !updateAvailable.value || !canRefresh()) return
    const waiting = registration?.waiting
    if (waiting) {
      isApplying.value = true
      pendingWorker = waiting
      watchWorker(waiting)
      startActivationTimeout(waiting)
      try {
        waiting.postMessage(SKIP_WAITING_MESSAGE, [])
      } catch {
        clearPendingAttempt()
        syncWaiting()
      }
      return
    }
    if (controllerChanged) {
      clearPendingAttempt()
      isApplying.value = true
      reloadOnce()
      return
    }
    syncWaiting()
  }

  onMounted(() => {
    const serviceWorker = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker
    if (!serviceWorker) return
    container = serviceWorker
    hadController = Boolean(container.controller)
    container.addEventListener('controllerchange', handleControllerChange)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    attached = true
    void registerPwa()
      .then((result) => {
        if (disposed || !result) return
        registration = result
        if (registration.waiting) updateAvailable.value = true
        registration.addEventListener('updatefound', handleUpdateFound)
        watchWorker(registration.waiting)
        watchWorker(registration.installing)
      })
      .catch(() => undefined)
  })

  onScopeDispose(() => {
    disposed = true
    clearPendingAttempt()
    if (attached) {
      container?.removeEventListener('controllerchange', handleControllerChange)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
    registration?.removeEventListener('updatefound', handleUpdateFound)
    for (const worker of workerListeners.keys()) detachWorker(worker)
    container = undefined
    registration = undefined
    attached = false
  })

  return { updateAvailable, isApplying, applyUpdate }
}
