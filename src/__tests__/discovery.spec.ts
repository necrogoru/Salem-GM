import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MESSAGES, pathForLocale, SITE_URL, SUPPORTED_LOCALES } from '@/locales'
import type { SupportedLocale } from '@/locales/types'
import { renderPages } from '@/render'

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
const MANIFEST_HREF = '/manifest.webmanifest'
const APPLE_TOUCH_ICON_HREF = '/icons/apple-touch-icon.png'
const parser = new DOMParser()

function pngSize(file: string): { width: number; height: number } {
  const image = readFileSync(file)
  expect(Array.from(image.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  return { width: image.readUInt32BE(16), height: image.readUInt32BE(20) }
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

  it('links the install manifest and Apple touch icon', () => {
    const manifests = page.head.querySelectorAll('link[rel="manifest"]')
    expect(manifests).toHaveLength(1)
    expect(manifests[0]?.getAttribute('href')).toBe(MANIFEST_HREF)

    const touchIcons = page.head.querySelectorAll('link[rel="apple-touch-icon"]')
    expect(touchIcons).toHaveLength(1)
    expect(touchIcons[0]?.getAttribute('href')).toBe(APPLE_TOUCH_ICON_HREF)
    expect(touchIcons[0]?.getAttribute('sizes')).toBe('180x180')
  })

  it('describes the localized WebApplication in one JSON-LD script', () => {
    const scripts = page.head.querySelectorAll('script[type="application/ld+json"]')
    expect(scripts).toHaveLength(1)
    expect(JSON.parse(scripts[0]?.textContent ?? 'null')).toEqual(expectedJsonLd(locale))
  })

  it('renders the localized lobby with summary, features and FAQ in emitted markup', async () => {
    const emitted = (await renderPages()).find((item) => item.locale === locale)
    if (!emitted) throw new Error(`Missing emitted page for ${locale}`)
    const emittedPage = parser.parseFromString(
      `<div id="app">${emitted.html}</div>`,
      'text/html'
    )
    const appRoot = emittedPage.body.querySelector('#app')
    const copy = MESSAGES[locale].lobby.information
    const details = appRoot?.querySelector('details')

    expect(appRoot?.querySelector('main')).not.toBeNull()
    expect(appRoot?.querySelectorAll('form input').length).toBeGreaterThan(0)
    expect(details).not.toBeNull()
    expect(details?.hasAttribute('open')).toBe(false)
    expect(text(details?.querySelector('summary'))).toBe(copy.title)
    expect(text(details?.querySelector('p'))).toBe(app.description)

    const features = details?.querySelectorAll('ul > li') ?? []
    expect(Array.from(features, text)).toEqual(copy.features)

    const questions = Array.from(details?.querySelectorAll('dt') ?? [], text)
    const answers = Array.from(details?.querySelectorAll('dd') ?? [], text)
    expect(questions).toEqual(copy.faqs.map((item) => item.question))
    expect(answers).toEqual(copy.faqs.map((item) => item.answer))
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
    expect(pngSize('public/og-image.png')).toEqual({ width: 1200, height: 630 })
  })
})

describe('installable app assets', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    id: string
    scope: string
    start_url: string
    display: string
    theme_color: string
    background_color: string
    icons: { src: string; sizes: string; type: string; purpose?: string }[]
  }

  it('describes one stable root-scoped standalone app identity', () => {
    expect(manifest.id).toBe('/')
    expect(manifest.scope).toBe('/')
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toBe('#12100e')
    expect(manifest.background_color).toBe('#12100e')
  })

  it('ships PNG icons for install and Apple touch', () => {
    const expectedIcons = [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
    expect(manifest.icons).toEqual(expectedIcons)

    for (const icon of expectedIcons) {
      const [width, height] = icon.sizes.split('x').map(Number)
      expect(pngSize(`public${icon.src}`)).toEqual({ width, height })
    }
    expect(pngSize(`public${APPLE_TOUCH_ICON_HREF}`)).toEqual({ width: 180, height: 180 })
  })
})
