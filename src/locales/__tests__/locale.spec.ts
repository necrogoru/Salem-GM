import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocaleContext, initLocale, setLocale, useLocale } from '@/composables/game/useLocale'
import {
  LOCALE_STORAGE_KEY,
  MESSAGES,
  localeFromPathname,
  pathForLocale,
  readStoredLocale,
  resolveBrowserLocale,
  resolveInitialLocale,
  SITE_URL,
  SUPPORTED_LOCALES
} from '@/locales'
import type { SupportedLocale } from '@/locales/types'

const OG_LOCALES = {
  en: 'en_US',
  es: 'es_ES',
  de: 'de_DE'
} as const

function mockNavigatorLanguages(languages: readonly string[], language = 'en-US') {
  Object.defineProperty(navigator, 'languages', {
    configurable: true,
    value: languages
  })
  Object.defineProperty(navigator, 'language', {
    configurable: true,
    value: language
  })
}

function metaContent(selector: string): string | null {
  return document.head.querySelector<HTMLMetaElement>(selector)?.getAttribute('content') ?? null
}

function expectDocumentMetadata(locale: SupportedLocale): void {
  const app = MESSAGES[locale].app
  const pageUrl = `${SITE_URL}${pathForLocale(locale)}`
  expect(document.documentElement.lang).toBe(locale)
  expect(document.title).toBe(app.documentTitle)
  expect(metaContent('meta[name="description"]')).toBe(app.description)
  expect(
    document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute('href')
  ).toBe(pageUrl)
  expect(metaContent('meta[property="og:site_name"]')).toBe(app.name)
  expect(metaContent('meta[property="og:title"]')).toBe(app.documentTitle)
  expect(metaContent('meta[property="og:description"]')).toBe(app.description)
  expect(metaContent('meta[property="og:url"]')).toBe(pageUrl)
  expect(metaContent('meta[property="og:locale"]')).toBe(OG_LOCALES[locale])
  const alternates = Array.from(
    document.head.querySelectorAll<HTMLMetaElement>('meta[property="og:locale:alternate"]'),
    (element) => element.getAttribute('content')
  )
  expect(alternates).toEqual(
    SUPPORTED_LOCALES.filter((item) => item !== locale).map((item) => OG_LOCALES[item])
  )
  expect(metaContent('meta[property="og:image:alt"]')).toBe(app.name)
  expect(metaContent('meta[name="twitter:title"]')).toBe(app.documentTitle)
  expect(metaContent('meta[name="twitter:description"]')).toBe(app.description)
  expect(metaContent('meta[name="twitter:image:alt"]')).toBe(app.name)
  const scripts = document.head.querySelectorAll<HTMLScriptElement>(
    'script[type="application/ld+json"]'
  )
  expect(scripts).toHaveLength(1)
  expect(JSON.parse(scripts[0]?.textContent ?? '')).toEqual({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: app.name,
    url: pageUrl,
    description: app.description,
    inLanguage: locale,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: 0,
      priceCurrency: 'USD'
    }
  })
}

describe('locale dictionaries', () => {
  it('ships localized app names, descriptions and Spanish document title', () => {
    expect(MESSAGES.en.app).toEqual({
      title: 'Salem 1692',
      name: 'Salem 1692 Game Master',
      documentTitle: 'Salem 1692 · Game Master',
      description:
        'Salem 1692 Game Master is a board game companion for 4–12 players with guided narration in English, Spanish and German.'
    })
    expect(MESSAGES.es.app).toEqual({
      title: 'Salem 1692',
      name: 'Salem 1692 Narrador',
      documentTitle: 'Salem 1692 · Narrador',
      description:
        'Salem 1692 Narrador es un acompañante para el juego de mesa de 4 a 12 jugadores con narración guiada en inglés, español y alemán.'
    })
    expect(MESSAGES.de.app).toEqual({
      title: 'Salem 1692',
      name: 'Salem 1692 Spielleiter',
      documentTitle: 'Salem 1692 · Spielleiter',
      description:
        'Salem 1692 Spielleiter ist ein Begleiter für das Brettspiel für 4–12 Spieler mit geführter Erzählung auf Englisch, Spanisch und Deutsch.'
    })
  })

  it('provides player status copy and error in every locale', () => {
    expect(MESSAGES.en.village.statusAction('Ana')).toBe('Change status for Ana')
    expect(MESSAGES.en.village.statusTitle('Ana')).toBe('Status for Ana')
    expect(MESSAGES.en.village.statusAlive).toBe('Alive')
    expect(MESSAGES.en.village.statusEliminated).toBe('Eliminated')

    expect(MESSAGES.es.village.statusAction('Ana')).toBe('Cambiar estado de Ana')
    expect(MESSAGES.es.village.statusTitle('Ana')).toBe('Estado de Ana')
    expect(MESSAGES.es.village.statusAlive).toBe('Viva')
    expect(MESSAGES.es.village.statusEliminated).toBe('Eliminada')

    expect(MESSAGES.de.village.statusAction('Ana')).toBe('Status von Ana ändern')
    expect(MESSAGES.de.village.statusTitle('Ana')).toBe('Status von Ana')
    expect(MESSAGES.de.village.statusAlive).toBe('Lebt')
    expect(MESSAGES.de.village.statusEliminated).toBe('Eliminiert')

    for (const locale of SUPPORTED_LOCALES) {
      const dict = MESSAGES[locale]
      expect(dict.village.statusAction('Beto')).toContain('Beto')
      expect(dict.village.statusTitle('Beto')).toContain('Beto')
      expect(dict.village.statusAlive).not.toBe(dict.village.statusEliminated)
      expect(dict.errors.statusOnlyAfterLobby.trim().length).toBeGreaterThan(0)
    }
  })

  it('provides every witch voice experiment copy key in every locale', () => {
    const expected = {
      en: {
        word: 'witch',
        settings: {
          label: 'Witch laugh experiment',
          toggleLabel: 'Toggle witch voice experiment',
          hint: 'Listens for “witch” or “witches” during the day and laughs after 3–6 mentions. Downloads a ~32 MB speech model on this device; audio never leaves it.',
          loadingNull: 'Downloading speech model…',
          loading42: 'Downloading speech model… 42%',
          ready: 'Speech model ready. Listening runs during the Day.',
          errors: {
            unsupported:
              'Voice trigger is not supported by this browser. The random laugh timer stays active.',
            microphone: 'Microphone access failed. The random laugh timer stays active.',
            model: 'Could not load the speech model. The random laugh timer stays active.'
          }
        },
        gameMaster: {
          badges: {
            preparing: 'Preparing',
            listening: 'Listening',
            laughing: 'Laughing',
            paused: 'Paused',
            fallback: 'Fallback'
          },
          downloadingNull: 'Downloading speech model…',
          downloading42: 'Downloading speech model… 42% · timer active',
          starting: 'Starting microphone…',
          listening: '“witch” heard 2 of 4 times',
          laughing: 'Listening resumes after the laugh.',
          paused: 'Audio is muted — voice trigger paused.',
          fallback: 'Voice trigger unavailable — random timer active.'
        }
      },
      es: {
        word: 'bruja',
        settings: {
          label: 'Experimento: risa de brujas',
          toggleLabel: 'Activar experimento de voz de brujas',
          hint: 'Escucha «bruja» o «brujas» durante el día y ríe tras 3–6 menciones. Descarga un modelo de voz de ~32 MB en este dispositivo; el audio no sale de él.',
          loadingNull: 'Descargando modelo de voz…',
          loading42: 'Descargando modelo de voz… 42 %',
          ready: 'Modelo listo. La escucha se activa durante el Día.',
          errors: {
            unsupported:
              'Este navegador no admite el disparo por voz. El temporizador aleatorio de risa sigue activo.',
            microphone:
              'No se pudo acceder al micrófono. El temporizador aleatorio de risa sigue activo.',
            model:
              'No se pudo cargar el modelo de voz. El temporizador aleatorio de risa sigue activo.'
          }
        },
        gameMaster: {
          badges: {
            preparing: 'Preparando',
            listening: 'Escuchando',
            laughing: 'Riendo',
            paused: 'En pausa',
            fallback: 'Alternativa'
          },
          downloadingNull: 'Descargando modelo de voz…',
          downloading42: 'Descargando modelo de voz… 42 % · temporizador activo',
          starting: 'Iniciando micrófono…',
          listening: '«bruja» escuchado 2 de 4',
          laughing: 'La escucha continúa tras la risa.',
          paused: 'Audio silenciado: escucha en pausa.',
          fallback: 'Disparo por voz no disponible: temporizador aleatorio activo.'
        }
      },
      de: {
        word: 'Hexe',
        settings: {
          label: 'Hexenlachen-Experiment',
          toggleLabel: 'Hexenlachen per Sprachauslöser umschalten',
          hint: 'Hört am Tag auf „Hexe“ oder „Hexen“ und lacht nach 3–6 Erwähnungen. Lädt ein Sprachmodell (~32 MB) auf dieses Gerät; Audio verlässt es nie.',
          loadingNull: 'Sprachmodell wird geladen…',
          loading42: 'Sprachmodell wird geladen… 42 %',
          ready: 'Modell bereit. Das Zuhören startet am Tag.',
          errors: {
            unsupported:
              'Sprachauslöser wird von diesem Browser nicht unterstützt. Der zufällige Lach-Timer bleibt aktiv.',
            microphone: 'Kein Mikrofonzugriff. Der zufällige Lach-Timer bleibt aktiv.',
            model:
              'Sprachmodell konnte nicht geladen werden. Der zufällige Lach-Timer bleibt aktiv.'
          }
        },
        gameMaster: {
          badges: {
            preparing: 'Vorbereitung',
            listening: 'Hört zu',
            laughing: 'Lacht',
            paused: 'Pausiert',
            fallback: 'Timer'
          },
          downloadingNull: 'Sprachmodell wird geladen…',
          downloading42: 'Sprachmodell wird geladen… 42 % · Timer aktiv',
          starting: 'Mikrofon wird gestartet…',
          listening: '„Hexe“ gehört: 2 von 4',
          laughing: 'Das Zuhören geht nach dem Lachen weiter.',
          paused: 'Ton ist stumm — Zuhören pausiert.',
          fallback: 'Sprachauslöser nicht verfügbar — Zufalls-Timer aktiv.'
        }
      }
    } as const

    for (const locale of SUPPORTED_LOCALES) {
      const copy = expected[locale]
      const { settings, gameMaster } = MESSAGES[locale]

      expect(settings.witchVoiceLabel).toBe(copy.settings.label)
      expect(settings.witchVoiceToggleLabel).toBe(copy.settings.toggleLabel)
      expect(settings.witchVoiceHint).toBe(copy.settings.hint)
      expect(settings.witchVoiceLoading(null)).toBe(copy.settings.loadingNull)
      expect(settings.witchVoiceLoading(42)).toBe(copy.settings.loading42)
      expect(settings.witchVoiceReady).toBe(copy.settings.ready)
      expect(settings.witchVoiceErrors).toEqual(copy.settings.errors)

      expect(gameMaster.witchVoiceBadgePreparing).toBe(copy.gameMaster.badges.preparing)
      expect(gameMaster.witchVoiceBadgeListening).toBe(copy.gameMaster.badges.listening)
      expect(gameMaster.witchVoiceBadgeLaughing).toBe(copy.gameMaster.badges.laughing)
      expect(gameMaster.witchVoiceBadgePaused).toBe(copy.gameMaster.badges.paused)
      expect(gameMaster.witchVoiceBadgeFallback).toBe(copy.gameMaster.badges.fallback)
      expect(gameMaster.witchVoiceDownloading(null)).toBe(copy.gameMaster.downloadingNull)
      expect(gameMaster.witchVoiceDownloading(42)).toBe(copy.gameMaster.downloading42)
      expect(gameMaster.witchVoiceStarting).toBe(copy.gameMaster.starting)
      expect(gameMaster.witchVoiceListening(copy.word, 2, 4)).toBe(copy.gameMaster.listening)
      expect(gameMaster.witchVoiceLaughing).toBe(copy.gameMaster.laughing)
      expect(gameMaster.witchVoicePaused).toBe(copy.gameMaster.paused)
      expect(gameMaster.witchVoiceFallback).toBe(copy.gameMaster.fallback)
    }
  })
})

describe('locale resolution and persistence', () => {
  const originalLanguages = Object.getOwnPropertyDescriptor(navigator, 'languages')
  const originalLanguage = Object.getOwnPropertyDescriptor(navigator, 'language')

  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    document.head.innerHTML = ''
  })

  afterEach(() => {
    if (originalLanguages) {
      Object.defineProperty(navigator, 'languages', originalLanguages)
    } else {
      Reflect.deleteProperty(navigator, 'languages')
    }
    if (originalLanguage) {
      Object.defineProperty(navigator, 'language', originalLanguage)
    } else {
      Reflect.deleteProperty(navigator, 'language')
    }
    window.history.replaceState(null, '', '/')
    document.head.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('maps supported locales to canonical paths and reads only the first path segment', () => {
    expect(pathForLocale('en')).toBe('/')
    expect(pathForLocale('es')).toBe('/es/')
    expect(pathForLocale('de')).toBe('/de/')

    for (const path of ['/es', '/es/', '/es/index.html', '/es//evil.example']) {
      expect(localeFromPathname(path)).toBe('es')
    }
    for (const path of ['/de', '/de/', '/de/index.html', '/de/../other']) {
      expect(localeFromPathname(path)).toBe('de')
    }
    for (const path of [
      '',
      '/',
      '/en',
      '/en/',
      '/essays',
      '/deutsch',
      '//evil',
      '/ES',
      '/es%2Ffoo'
    ]) {
      expect(localeFromPathname(path)).toBeNull()
    }
  })

  it('resolves regional and ranked browser languages and falls back to English', () => {
    expect(resolveBrowserLocale(['de-AT', 'en-US'])).toBe('de')
    expect(resolveBrowserLocale(['es-MX', 'en-US'])).toBe('es')
    expect(resolveBrowserLocale(['fr-FR', 'de-CH', 'es-ES'])).toBe('de')
    expect(resolveBrowserLocale(['fr-FR', 'ja-JP'])).toBe('en')
    expect(resolveBrowserLocale([])).toBe('en')
  })

  it('resolves locale from pathname before stored locale and browser languages', () => {
    mockNavigatorLanguages(['de-DE'])
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de')
    window.history.replaceState(null, '', '/es/')

    expect(resolveInitialLocale()).toBe('es')
    expect(initLocale()).toBe('es')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('de')
    expectDocumentMetadata('es')
  })

  it('does not persist inferred browser locale on init and normalizes to its path', () => {
    mockNavigatorLanguages(['de-AT'])
    const initial = initLocale()

    expect(initial).toBe('de')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    expect(window.location.pathname).toBe('/de/')
    expect(document.documentElement.lang).toBe('de')
    expect(document.title).toBe('Salem 1692 · Spielleiter')
  })

  it('prefers valid explicit storage over browser preferences and ignores malformed storage', () => {
    mockNavigatorLanguages(['de-AT'])
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es')

    expect(initLocale()).toBe('es')
    expect(document.documentElement.lang).toBe('es')
    expect(window.location.pathname).toBe('/es/')

    window.history.replaceState(null, '', '/')
    localStorage.setItem(LOCALE_STORAGE_KEY, '../../de')
    expect(readStoredLocale()).toBeNull()
    expect(initLocale()).toBe('de')
    expect(window.location.pathname).toBe('/de/')
  })

  it('survives inaccessible localStorage in privacy mode', () => {
    mockNavigatorLanguages(['es-MX'])
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      }
    })

    try {
      expect(readStoredLocale()).toBeNull()
      expect(initLocale()).toBe('es')
      expect(window.location.pathname).toBe('/es/')
      setLocale('de')
      expect(useLocale().locale.value).toBe('de')
      expect(document.documentElement.lang).toBe('de')
      expect(window.location.pathname).toBe('/de/')
    } finally {
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor)
    }
  })

  it('normalizes URLs on init and setLocale without losing search or hash', () => {
    mockNavigatorLanguages(['en-US'])
    window.history.replaceState(null, '', '/?utm=1#rules')
    initLocale()
    expect(window.location.pathname).toBe('/')
    expect(window.location.search).toBe('?utm=1')
    expect(window.location.hash).toBe('#rules')

    setLocale('es')
    expect(window.location.pathname).toBe('/es/')
    expect(window.location.search).toBe('?utm=1')
    expect(window.location.hash).toBe('#rules')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es')
    expectDocumentMetadata('es')

    setLocale('de')
    expect(window.location.pathname).toBe('/de/')
    expect(window.location.search).toBe('?utm=1')
    expect(window.location.hash).toBe('#rules')
    expectDocumentMetadata('de')

    setLocale('en')
    expect(window.location.pathname).toBe('/')
    expectDocumentMetadata('en')
  })

  it('does not replace history when the pathname already matches the canonical path', () => {
    mockNavigatorLanguages(['en-US'])
    window.history.replaceState(null, '', '/de/')
    const replaceState = vi.spyOn(window.history, 'replaceState')

    expect(initLocale()).toBe('de')
    expect(replaceState).not.toHaveBeenCalled()

    setLocale('de')
    expect(replaceState).not.toHaveBeenCalled()
  })

  it('persists only explicit setLocale selections and updates document metadata', () => {
    mockNavigatorLanguages(['en-US'])
    initLocale()
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    expect(window.location.pathname).toBe('/')
    expectDocumentMetadata('en')

    setLocale('de')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('de')
    expect(window.location.pathname).toBe('/de/')
    expect(document.documentElement.lang).toBe('de')
    expect(document.title).toBe('Salem 1692 · Spielleiter')
    expectDocumentMetadata('de')
  })

  it('ignores unsupported locales passed to setLocale', () => {
    mockNavigatorLanguages(['en-US'])
    initLocale()
    const replaceState = vi.spyOn(window.history, 'replaceState')

    setLocale('fr' as SupportedLocale)

    expect(useLocale().locale.value).toBe('en')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    expect(window.location.pathname).toBe('/')
    expect(replaceState).not.toHaveBeenCalled()
    expectDocumentMetadata('en')
  })

  it('creates metadata from an empty head and upserts existing tags without duplicates', () => {
    mockNavigatorLanguages(['en-US'])
    document.head.innerHTML = ''
    initLocale()
    expectDocumentMetadata('en')

    const description = document.head.querySelector('meta[name="description"]')
    const canonical = document.head.querySelector('link[rel="canonical"]')
    description?.setAttribute('content', 'stale')
    canonical?.setAttribute('href', 'https://evil.example/')
    for (let index = 0; index < 3; index++) {
      const alternate = document.createElement('meta')
      alternate.setAttribute('property', 'og:locale:alternate')
      alternate.setAttribute('content', 'xx_XX')
      document.head.appendChild(alternate)
    }
    const extraScript = document.createElement('script')
    extraScript.type = 'application/ld+json'
    extraScript.textContent = '{"@type":"Thing"}'
    document.head.appendChild(extraScript)

    setLocale('es')

    expectDocumentMetadata('es')
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1)
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
    expect(document.head.querySelectorAll('meta[property="og:locale:alternate"]')).toHaveLength(2)
    expect(document.head.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1)
  })

  it('normalizes hostile paths to fixed locale URLs and never reflects them in metadata', () => {
    mockNavigatorLanguages(['en-US'])
    window.history.replaceState(null, '', '/es//evil.example?next=/de/../other#x')

    expect(localeFromPathname(window.location.pathname)).toBe('es')
    expect(initLocale()).toBe('es')
    expect(window.location.pathname).toBe('/es/')
    expect(window.location.search).toBe('?next=/de/../other')
    expect(window.location.hash).toBe('#x')
    expectDocumentMetadata('es')
    expect(document.head.innerHTML).not.toContain('evil.example')
    expect(document.head.innerHTML).not.toContain('..')
  })

  it('creates isolated locale contexts without touching the document, URL, storage, or shared state', () => {
    mockNavigatorLanguages(['en-US'])
    initLocale()
    const replaceState = vi.spyOn(window.history, 'replaceState')
    const originalTitle = document.title

    const es = createLocaleContext('es')
    const de = createLocaleContext('de')

    expect(es.messages.value.lobby.registrationTitle).toBe('Registro de jugadores')
    expect(de.messages.value.lobby.registrationTitle).toBe('Spieler anmelden')
    expect(useLocale().locale.value).toBe('en')
    expect(document.title).toBe(originalTitle)
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    expect(replaceState).not.toHaveBeenCalled()
  })

  it('initializes from an explicit locale without persisting or resolving preferences', () => {
    mockNavigatorLanguages(['de-DE'])
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de')
    window.history.replaceState(null, '', '/')

    expect(initLocale('es')).toBe('es')
    expect(useLocale().locale.value).toBe('es')
    expect(window.location.pathname).toBe('/es/')
    expect(document.documentElement.lang).toBe('es')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('de')
    expectDocumentMetadata('es')
  })

  it('provides complete lobby information with matching copy counts in every locale', () => {
    const catalogs = SUPPORTED_LOCALES.map((locale) => MESSAGES[locale].lobby.information)

    for (const info of catalogs) {
      expect(info.title.trim().length).toBeGreaterThan(0)
      expect(info.featuresTitle.trim().length).toBeGreaterThan(0)
      expect(info.faqTitle.trim().length).toBeGreaterThan(0)
      expect(info.features).toHaveLength(4)
      expect(info.features.every((item) => item.trim().length > 0)).toBe(true)
      expect(info.faqs).toHaveLength(4)
      expect(
        info.faqs.every(
          (item) => item.question.trim().length > 0 && item.answer.trim().length > 0
        )
      ).toBe(true)
    }

    const [first, ...rest] = catalogs
    for (const info of rest) {
      expect(info.features).toHaveLength(first?.features.length ?? 0)
      expect(info.faqs).toHaveLength(first?.faqs.length ?? 0)
    }
  })

  it('provides localized avatar labels and help without character details', () => {
    expect(MESSAGES.en.lobby.pickerTitle).toBe('Choose your avatar')
    expect(MESSAGES.en.lobby.avatarHint).toBe(
      'Your avatar is just for display. Your card determines your character.'
    )
    for (const locale of SUPPORTED_LOCALES) {
      const dict = MESSAGES[locale]
      expect(dict.common.avatarLabel(1)).toContain('1')
      expect(dict.common.avatarLabel(12)).toContain('12')
      expect(dict.common.avatarLabel(1)).not.toBe(dict.common.avatarLabel(2))
      expect(dict.lobby.pickerTitle.trim().length).toBeGreaterThan(0)
      expect(dict.lobby.avatarHint.trim().length).toBeGreaterThan(0)
      expect(dict.lobby.reviewTitle.trim().length).toBeGreaterThan(0)
      expect(dict.errors.missingCharacter.trim().length).toBeGreaterThan(0)
      expect('characters' in dict).toBe(false)
    }
  })
})
