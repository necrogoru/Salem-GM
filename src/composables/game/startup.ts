import { nextTick } from 'vue'
import { createGameApp } from '@/composables/game/createGameApp'
import { initLocale } from '@/composables/game/useLocale'
import { DEFAULT_LOCALE, localeFromPathname } from '@/locales'

const BOOTING_CLASS = 'sal-booting'

export function releaseLoading(): void {
  if (typeof document === 'undefined') return
  document.documentElement.classList.remove(BOOTING_CLASS)
}

export async function startLobby(): Promise<void> {
  try {
    const container = document.querySelector('#app')
    if (!container) throw new Error('Missing #app container')

    if (container.childElementCount > 0) {
      const { app } = createGameApp({
        mode: 'hydrate',
        locale: localeFromPathname(window.location.pathname) ?? DEFAULT_LOCALE
      })
      app.mount(container)
      initLocale()
    } else {
      initLocale()
      const { app } = createGameApp()
      app.mount(container)
    }

    await nextTick()
  } finally {
    releaseLoading()
  }
}
