import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MESSAGES, pathForLocale, SITE_URL, SUPPORTED_LOCALES } from '@/locales'
import type { SupportedLocale } from '@/locales/types'

const OG_LOCALES: { [L in SupportedLocale]: string } = {
  en: 'en_US',
  es: 'es_ES',
  de: 'de_DE'
}

const PAGE_FILES: { [L in SupportedLocale]: string } = {
  en: 'index.html',
  es: 'es/index.html',
  de: 'de/index.html'
}

const HREFLANG_ORDER = ['en', 'es', 'de'] as const
const SHARE_URL = `${SITE_URL}/og-image.png`
const parser = new DOMParser()

const PAGE_COPY: {
  [L in SupportedLocale]: {
    featuresTitle: string
    features: string[]
    faqTitle: string
    faqs: [string, string][]
  }
} = {
  en: {
    featuresTitle: 'Features',
    features: [
      'Register 4–12 players with unique Salem characters.',
      'Guided Dawn, Day and Night phases with spoken narration.',
      'Runs in the browser on one phone at the center of the table.',
      'Screen wake lock, fullscreen mode and an in-app rules guide.'
    ],
    faqTitle: 'Frequently asked questions',
    faqs: [
      [
        'What is Salem 1692 Game Master?',
        'It is a browser companion for the Salem 1692 board game that guides player setup and the Dawn, Day and Night phases from one phone at the table.'
      ],
      [
        'How many players are supported?',
        'It supports 4 to 12 players, each with a unique Salem character.'
      ],
      [
        'Which languages are available?',
        'The interface and guided narration are available in English, Spanish and German.'
      ],
      [
        'Do I need to install an app?',
        'No. It runs in a modern web browser and requires no installation.'
      ]
    ]
  },
  es: {
    featuresTitle: 'Funciones',
    features: [
      'Registra de 4 a 12 jugadores con personajes únicos de Salem.',
      'Fases de El Alba, Día y Noche guiadas con narración en voz alta.',
      'Funciona en el navegador en un solo teléfono en el centro de la mesa.',
      'Mantiene la pantalla activa, con modo de pantalla completa y guía de reglas integrada.'
    ],
    faqTitle: 'Preguntas frecuentes',
    faqs: [
      [
        '¿Qué es Salem 1692 Narrador?',
        'Es un acompañante en el navegador para el juego de mesa Salem 1692 que guía el registro de jugadores y las fases de El Alba, Día y Noche desde un solo teléfono en la mesa.'
      ],
      [
        '¿Cuántos jugadores admite?',
        'Admite de 4 a 12 jugadores, cada uno con un personaje único de Salem.'
      ],
      [
        '¿En qué idiomas está disponible?',
        'La interfaz y la narración guiada están disponibles en inglés, español y alemán.'
      ],
      [
        '¿Necesito instalar una aplicación?',
        'No. Funciona en un navegador web moderno y no requiere instalación.'
      ]
    ]
  },
  de: {
    featuresTitle: 'Funktionen',
    features: [
      '4–12 Spieler mit einzigartigen Salem-Charakteren anmelden.',
      'Geführte Phasen Morgengrauen, Tag und Nacht mit gesprochener Erzählung.',
      'Läuft im Browser auf einem Smartphone in der Tischmitte.',
      'Hält den Bildschirm aktiv, mit Vollbildmodus und integrierter Anleitung.'
    ],
    faqTitle: 'Häufige Fragen',
    faqs: [
      [
        'Was ist Salem 1692 Spielleiter?',
        'Salem 1692 Spielleiter ist ein Browser-Begleiter für das Brettspiel Salem 1692, der die Spieleranmeldung und die Phasen Morgengrauen, Tag und Nacht von einem Smartphone am Tisch aus anleitet.'
      ],
      [
        'Wie viele Spieler werden unterstützt?',
        'Unterstützt werden 4 bis 12 Spieler, jeder mit einem einzigartigen Salem-Charakter.'
      ],
      [
        'In welchen Sprachen ist die App verfügbar?',
        'Benutzeroberfläche und geführte Erzählung sind auf Englisch, Spanisch und Deutsch verfügbar.'
      ],
      [
        'Muss ich eine App installieren?',
        'Nein. Die App läuft in einem modernen Webbrowser und erfordert keine Installation.'
      ]
    ]
  }
}

function parsePage(file: string): Document {
  return parser.parseFromString(readFileSync(file, 'utf8'), 'text/html')
}

function meta(page: Document, attribute: 'name' | 'property', key: string): string | null {
  return page.head.querySelector(`meta[${attribute}="${key}"]`)?.getAttribute('content') ?? null
}

function text(element: Element | null | undefined): string {
  return element?.textContent.trim().replace(/\s+/g, ' ') ?? ''
}

function hreflangEntries(): [string, string][] {
  return [
    ...HREFLANG_ORDER.map(
      (locale): [string, string] => [
        locale,
        `${SITE_URL}${pathForLocale(locale)}`
      ]
    ),
    ['x-default', `${SITE_URL}${pathForLocale('en')}`]
  ]
}

function expectedJsonLd(locale: SupportedLocale) {
  const app = MESSAGES[locale].app
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: app.name,
    url: `${SITE_URL}${pathForLocale(locale)}`,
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
  }
}

describe.each(SUPPORTED_LOCALES)('localized discovery page: %s', (locale) => {
  const file = PAGE_FILES[locale]
  const page = parsePage(file)
  const app = MESSAGES[locale].app
  const pageUrl = `${SITE_URL}${pathForLocale(locale)}`

  it('has localized language, title and description', () => {
    expect(page.documentElement.getAttribute('lang')).toBe(locale)
    expect(page.title).toBe(app.documentTitle)
    expect(page.head.querySelectorAll('meta[name="description"]')).toHaveLength(1)
    expect(meta(page, 'name', 'description')).toBe(app.description)
  })

  it('declares a self-referencing canonical and reciprocal hreflang links', () => {
    const canonicals = page.head.querySelectorAll('link[rel="canonical"]')
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0]?.getAttribute('href')).toBe(pageUrl)

    const alternates = Array.from(
      page.head.querySelectorAll('link[rel="alternate"][hreflang]'),
      (link): [string, string] => [
        link.getAttribute('hreflang') ?? '',
        link.getAttribute('href') ?? ''
      ]
    )
    expect(alternates).toEqual(hreflangEntries())
  })

  it('publishes localized Open Graph and Twitter tags', () => {
    expect(meta(page, 'property', 'og:type')).toBe('website')
    expect(meta(page, 'property', 'og:site_name')).toBe(app.name)
    expect(meta(page, 'property', 'og:title')).toBe(app.documentTitle)
    expect(meta(page, 'property', 'og:description')).toBe(app.description)
    expect(meta(page, 'property', 'og:url')).toBe(pageUrl)
    expect(meta(page, 'property', 'og:locale')).toBe(OG_LOCALES[locale])
    const alternates = Array.from(
      page.head.querySelectorAll<HTMLMetaElement>('meta[property="og:locale:alternate"]'),
      (element) => element.getAttribute('content')
    )
    expect(alternates).toEqual(
      SUPPORTED_LOCALES.filter((item) => item !== locale).map((item) => OG_LOCALES[item])
    )
    expect(meta(page, 'property', 'og:image')).toBe(SHARE_URL)
    expect(meta(page, 'property', 'og:image:width')).toBe('1200')
    expect(meta(page, 'property', 'og:image:height')).toBe('630')
    expect(meta(page, 'property', 'og:image:alt')).toBe(app.name)

    expect(meta(page, 'name', 'twitter:card')).toBe('summary_large_image')
    expect(meta(page, 'name', 'twitter:title')).toBe(app.documentTitle)
    expect(meta(page, 'name', 'twitter:description')).toBe(app.description)
    expect(meta(page, 'name', 'twitter:image')).toBe(SHARE_URL)
    expect(meta(page, 'name', 'twitter:image:alt')).toBe(app.name)
  })

  it('describes the localized WebApplication in one JSON-LD script', () => {
    const scripts = page.head.querySelectorAll('script[type="application/ld+json"]')
    expect(scripts).toHaveLength(1)
    expect(JSON.parse(scripts[0]?.textContent ?? 'null')).toEqual(expectedJsonLd(locale))
  })

  it('renders localized summary, features and FAQ in #app before Vue mounts', () => {
    const copy = PAGE_COPY[locale]
    const main = page.body.querySelector('#app main')
    expect(main).not.toBeNull()
    expect(Array.from(main?.children ?? [], (child) => child.tagName)).toEqual([
      'H1',
      'P',
      'H2',
      'UL',
      'H2',
      'DL'
    ])

    const heading = main?.querySelector('h1')
    expect(text(heading)).toBe(app.name)
    expect(text(heading?.nextElementSibling)).toBe(app.description)

    const sections = main?.querySelectorAll(':scope > h2') ?? []
    expect(Array.from(sections, text)).toEqual([copy.featuresTitle, copy.faqTitle])

    const features = main?.querySelectorAll('ul > li') ?? []
    expect(Array.from(features, text)).toEqual(copy.features)

    const faq = main?.querySelector('dl')
    const questions = Array.from(faq?.querySelectorAll('dt') ?? [], text)
    const answers = Array.from(faq?.querySelectorAll('dd') ?? [], text)
    expect(questions).toEqual(copy.faqs.map(([question]) => question))
    expect(answers).toEqual(copy.faqs.map(([, answer]) => answer))
  })
})

describe('search discovery', () => {
  it('allows all crawlers and directs them to the sitemap', () => {
    const robots = readFileSync('public/robots.txt', 'utf8')
    expect(robots.trim().split(/\r?\n/).filter(Boolean)).toEqual([
      'User-agent: *',
      'Allow: /',
      `Sitemap: ${SITE_URL}/sitemap.xml`
    ])
  })

  it('lists all three localized pages with reciprocal xhtml alternates in the sitemap', () => {
    const xml = readFileSync('public/sitemap.xml', 'utf8')
    const sitemap = parser.parseFromString(xml, 'application/xml')
    expect(sitemap.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    expect(sitemap.documentElement.getAttribute('xmlns:xhtml')).toBe(
      'http://www.w3.org/1999/xhtml'
    )

    const urls = Array.from(
      sitemap.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'url')
    )
    const expectedUrls = HREFLANG_ORDER.map((locale) => `${SITE_URL}${pathForLocale(locale)}`)
    expect(
      urls.map(
        (url) =>
          url.getElementsByTagNameNS(
            'http://www.sitemaps.org/schemas/sitemap/0.9',
            'loc'
          )[0]?.textContent
      )
    ).toEqual(expectedUrls)

    for (const url of urls) {
      const links = Array.from(
        url.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link'),
        (link) => [
          link.getAttribute('rel'),
          link.getAttribute('hreflang'),
          link.getAttribute('href')
        ]
      )
      expect(links).toEqual(
        hreflangEntries().map(([hreflang, href]) => ['alternate', hreflang, href])
      )
    }
  })

  it('ships a 1200x630 PNG share image', () => {
    const image = readFileSync('public/og-image.png')
    expect(Array.from(image.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(image.readUInt32BE(16)).toBe(1200)
    expect(image.readUInt32BE(20)).toBe(630)
  })
})
