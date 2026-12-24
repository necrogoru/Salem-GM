import { de } from '@/locales/de'
import { en } from '@/locales/en'
import { es } from '@/locales/es'
import type { LocaleMessages, SupportedLocale } from '@/locales/types'

export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ['en', 'de', 'es']
export const LOCALE_OPTIONS: readonly { code: SupportedLocale; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' }
]
export const DEFAULT_LOCALE: SupportedLocale = 'en'
export const LOCALE_STORAGE_KEY = 'salem-gm:locale'
export const SITE_URL = 'https://salem-1692-game-master.online'
export const LOCALE_PATHS: Record<SupportedLocale, '/' | '/es/' | '/de/'> = {
  en: '/',
  es: '/es/',
  de: '/de/'
}

export const MESSAGES: Record<SupportedLocale, LocaleMessages> = {
  en,
  de,
  es
}

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return value === 'en' || value === 'de' || value === 'es'
}

export function pathForLocale(locale: SupportedLocale): '/' | '/es/' | '/de/' {
  return LOCALE_PATHS[locale]
}

export function localeFromPathname(pathname: string): SupportedLocale | null {
  if (pathname === '/es' || pathname.startsWith('/es/')) return 'es'
  if (pathname === '/de' || pathname.startsWith('/de/')) return 'de'
  return null
}

export function resolveBrowserLocale(languages?: readonly string[]): SupportedLocale {
  const candidates = languages ?? getNavigatorLanguages()
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue
    const primary = raw.trim().toLowerCase().split(/[-_]/)[0]
    if (isSupportedLocale(primary)) return primary
  }
  return DEFAULT_LOCALE
}

function getNavigatorLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return []
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages
  }
  return typeof navigator.language === 'string' && navigator.language ? [navigator.language] : []
}

export function readStoredLocale(): SupportedLocale | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY)
    return isSupportedLocale(stored) ? stored : null
  } catch {
    return null
  }
}

export function writeStoredLocale(locale: SupportedLocale): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function resolveInitialLocale(): SupportedLocale {
  return localeFromPathname(getPathname()) ?? readStoredLocale() ?? resolveBrowserLocale()
}

function getPathname(): string {
  return typeof location === 'undefined' ? '' : location.pathname
}
