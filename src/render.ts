import { renderToString } from 'vue/server-renderer'
import { createGameApp } from '@/composables/game/createGameApp'
import { MESSAGES, pathForLocale, SUPPORTED_LOCALES } from '@/locales'
import type { SupportedLocale } from '@/locales/types'

export interface RenderedPage {
  locale: SupportedLocale
  path: string
  html: string
  loadingLabel: string
}

export async function renderLocale(locale: SupportedLocale): Promise<string> {
  const { app } = createGameApp({ mode: 'server', locale })
  return renderToString(app)
}

export async function renderPages(): Promise<RenderedPage[]> {
  return Promise.all(
    SUPPORTED_LOCALES.map(async (locale) => ({
      locale,
      path: pathForLocale(locale),
      html: await renderLocale(locale),
      loadingLabel: MESSAGES[locale].common.loading
    }))
  )
}
