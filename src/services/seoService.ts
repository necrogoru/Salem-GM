import { MESSAGES, pathForLocale, SITE_URL, SUPPORTED_LOCALES } from '@/locales'
import type { SupportedLocale } from '@/locales/types'

const OG_LOCALES: Record<SupportedLocale, string> = {
  en: 'en_US',
  es: 'es_ES',
  de: 'de_DE'
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attribute}="${key}"]`
  let meta = document.head.querySelector<HTMLMetaElement>(selector)
  if (!meta) {
    meta = document.createElement('meta')
    meta.setAttribute(attribute, key)
    document.head.appendChild(meta)
  }
  meta.setAttribute('content', content)
}

function upsertCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

function syncAlternateLocales(locale: SupportedLocale): void {
  const existing = Array.from(
    document.head.querySelectorAll<HTMLMetaElement>('meta[property="og:locale:alternate"]')
  )
  const alternates = SUPPORTED_LOCALES.filter((item) => item !== locale)
  for (const [index, alternate] of alternates.entries()) {
    let meta = existing[index]
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('property', 'og:locale:alternate')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', OG_LOCALES[alternate])
  }
  for (const extra of existing.slice(alternates.length)) {
    extra.remove()
  }
}

function syncJsonLd(locale: SupportedLocale): void {
  const app = MESSAGES[locale].app
  const data = {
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
  const scripts = Array.from(
    document.head.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
  )
  let script = scripts[0]
  if (!script) {
    script = document.createElement('script')
    script.setAttribute('type', 'application/ld+json')
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify(data, null, 2)
  for (const extra of scripts.slice(1)) {
    extra.remove()
  }
}

export function applyDocumentSeo(locale: SupportedLocale): void {
  if (typeof document === 'undefined') return
  const app = MESSAGES[locale].app
  const pageUrl = `${SITE_URL}${pathForLocale(locale)}`
  document.documentElement.lang = locale
  document.title = app.documentTitle
  upsertMeta('name', 'description', app.description)
  upsertCanonical(pageUrl)
  upsertMeta('property', 'og:site_name', app.name)
  upsertMeta('property', 'og:title', app.documentTitle)
  upsertMeta('property', 'og:description', app.description)
  upsertMeta('property', 'og:url', pageUrl)
  upsertMeta('property', 'og:locale', OG_LOCALES[locale])
  syncAlternateLocales(locale)
  upsertMeta('property', 'og:image:alt', app.name)
  upsertMeta('name', 'twitter:title', app.documentTitle)
  upsertMeta('name', 'twitter:description', app.description)
  upsertMeta('name', 'twitter:image:alt', app.name)
  syncJsonLd(locale)
}
