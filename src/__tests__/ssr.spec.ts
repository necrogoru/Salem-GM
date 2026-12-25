// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { createGameApp } from '@/composables/game/createGameApp'
import { useLocale } from '@/composables/game/useLocale'
import { LOCALE_STORAGE_KEY, MESSAGES, SUPPORTED_LOCALES } from '@/locales'
import { STORAGE_KEY } from '@/stores/gameStore'

describe('server-rendered lobby', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(SUPPORTED_LOCALES)(
    'renders the localized %s lobby from an explicit locale and fresh Pinia',
    async (locale) => {
      const { app } = createGameApp({ mode: 'server', locale })
      const html = await renderToString(app)
      const messages = MESSAGES[locale]

      expect(html).toContain(messages.lobby.registrationTitle)
      expect(html).toContain(messages.lobby.playerNameLabel)
      expect(html).toContain(messages.lobby.addPlayer)
      expect(html).toContain('<input')

      for (const other of SUPPORTED_LOCALES.filter((item) => item !== locale)) {
        expect(html).not.toContain(MESSAGES[other].lobby.registrationTitle)
      }
    }
  )

  it('ignores device storage and leaves shared locale state untouched', async () => {
    const getItem = vi.fn<(key: string) => string | null>((key) => {
      if (key === LOCALE_STORAGE_KEY) return 'de'
      if (key === STORAGE_KEY) {
        return JSON.stringify({ phase: 'day', players: [], nightNumber: 1 })
      }
      return null
    })
    vi.stubGlobal('localStorage', {
      getItem,
      setItem: vi.fn<() => void>(),
      removeItem: vi.fn<() => void>(),
      clear: vi.fn<() => void>()
    })
    vi.stubGlobal('navigator', { languages: ['de-DE'], language: 'de-DE' })

    expect(useLocale().locale.value).toBe('de')
    getItem.mockClear()

    const { app } = createGameApp({ mode: 'server', locale: 'es' })
    const html = await renderToString(app)

    expect(html).toContain(MESSAGES.es.lobby.registrationTitle)
    expect(html).not.toContain(MESSAGES.de.lobby.registrationTitle)
    expect(html).not.toContain(MESSAGES.en.lobby.registrationTitle)
    expect(html).not.toContain(MESSAGES.es.gameMaster.dayTitle)
    expect(getItem).not.toHaveBeenCalled()
    expect(useLocale().locale.value).toBe('de')
  })
})
