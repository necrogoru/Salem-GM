import { createApp, createSSRApp, type App as VueApp } from 'vue'
import type { Pinia } from 'pinia'
import App from '@/App.vue'
import {
  createLocaleContext,
  initLocale,
  LOCALE_INJECTION_KEY
} from '@/composables/game/useLocale'
import { DEFAULT_LOCALE } from '@/locales'
import type { SupportedLocale } from '@/locales/types'
import { createGamePinia } from '@/stores/gameStore'

export type GameAppMode = 'client' | 'hydrate' | 'server'

export interface CreateGameAppOptions {
  mode?: GameAppMode
  locale?: SupportedLocale
  deferRestore?: boolean
}

export interface GameApp {
  app: VueApp<Element>
  pinia: Pinia
}

export function createGameApp(options: CreateGameAppOptions = {}): GameApp {
  const mode = options.mode ?? 'client'
  const pinia = createGamePinia({ deferRestore: options.deferRestore ?? mode !== 'client' })

  if (mode === 'server') {
    const app = createSSRApp(App)
    app.use(pinia)
    app.provide(LOCALE_INJECTION_KEY, createLocaleContext(options.locale ?? DEFAULT_LOCALE))
    return { app, pinia }
  }

  if (options.locale) initLocale(options.locale)
  const app = mode === 'hydrate' ? createSSRApp(App) : createApp(App)
  app.use(pinia)
  return { app, pinia }
}
