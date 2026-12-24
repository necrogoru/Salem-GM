import { computed, readonly, ref } from 'vue'
import {
  isSupportedLocale,
  MESSAGES,
  pathForLocale,
  resolveInitialLocale,
  writeStoredLocale
} from '@/locales'
import type { SupportedLocale } from '@/locales/types'
import { applyDocumentSeo } from '@/services/seoService'
import type { GameErrorKey } from '@/types/game'

const localeRef = ref<SupportedLocale>(resolveInitialLocale())

function replaceLocalePath(locale: SupportedLocale): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  const path = pathForLocale(locale)
  if (location.pathname === path) return
  history.replaceState(null, '', `${path}${location.search}${location.hash}`)
}

export function initLocale(): SupportedLocale {
  const initial = resolveInitialLocale()
  localeRef.value = initial
  applyDocumentSeo(initial)
  replaceLocalePath(initial)
  return initial
}

export function setLocale(next: SupportedLocale): void {
  if (!isSupportedLocale(next)) return
  localeRef.value = next
  writeStoredLocale(next)
  applyDocumentSeo(next)
  replaceLocalePath(next)
}

export function useLocale() {
  const messages = computed(() => MESSAGES[localeRef.value])

  function translateError(key: GameErrorKey): string {
    return messages.value.errors[key]
  }

  return {
    locale: readonly(localeRef),
    messages,
    setLocale,
    translateError
  }
}
