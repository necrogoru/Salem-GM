const SERVICE_WORKER_URL = '/sw.js'
const SERVICE_WORKER_SCOPE = '/'

let registrationRequest: Promise<ServiceWorkerRegistration | undefined> | undefined

function isSupported(): boolean {
  return (
    import.meta.env.PROD &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  )
}

export function registerPwa(): Promise<ServiceWorkerRegistration | undefined> {
  if (!isSupported()) return Promise.resolve(undefined)
  if (!registrationRequest) {
    try {
      registrationRequest = navigator.serviceWorker
        .register(SERVICE_WORKER_URL, {
          scope: SERVICE_WORKER_SCOPE,
          updateViaCache: 'none'
        })
        .catch(() => {
          registrationRequest = undefined
          return undefined
        })
    } catch {
      return Promise.resolve(undefined)
    }
  }
  return registrationRequest
}

export function reloadPwaPage(): void {
  window.location.reload()
}
