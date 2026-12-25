import {
  computed,
  hasInjectionContext,
  inject,
  readonly,
  ref,
  type ComputedRef,
  type InjectionKey,
  type Ref
} from 'vue'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  MESSAGES,
  pathForLocale,
  resolveInitialLocale,
  writeStoredLocale
} from '@/locales'
import type { LocaleMessages, SupportedLocale } from '@/locales/types'
import { applyDocumentSeo } from '@/services/seoService'
import type { GameErrorKey } from '@/types/game'

export interface LocaleContext {
  locale: Readonly<Ref<SupportedLocale>>
  messages: ComputedRef<LocaleMessages>
  setLocale: (next: SupportedLocale) => void
  translateError: (key: GameErrorKey) => string
}

export const LOCALE_INJECTION_KEY: InjectionKey<LocaleContext> = Symbol('locale')

function replaceLocalePath(locale: SupportedLocale): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  const path = pathForLocale(locale)
  if (location.pathname === path) return
  history.replaceState(null, '', `${path}${location.search}${location.hash}`)
}

function commitLocale(state: Ref<SupportedLocale>, next: SupportedLocale, persist: boolean): void {
  if (!isSupportedLocale(next)) return
  state.value = next
  if (persist) writeStoredLocale(next)
  applyDocumentSeo(next)
  replaceLocalePath(next)
}

function contextForState(state: Ref<SupportedLocale>): LocaleContext {
  const messages = computed(() => MESSAGES[state.value])
  return {
    locale: readonly(state),
    messages,
    setLocale: (next) => {
      commitLocale(state, next, true)
    },
    translateError: (key) => messages.value.errors[key]
  }
}

export function createLocaleContext(initial: SupportedLocale): LocaleContext {
  const state = ref<SupportedLocale>(isSupportedLocale(initial) ? initial : DEFAULT_LOCALE)
  return contextForState(state)
}

let defaultState: Ref<SupportedLocale> | null = null
let defaultContext: LocaleContext | null = null

function getDefaultState(): Ref<SupportedLocale> {
  defaultState ??= ref(resolveInitialLocale())
  return defaultState
}

function getDefaultContext(): LocaleContext {
  defaultContext ??= contextForState(getDefaultState())
  return defaultContext
}

export function initLocale(initial?: SupportedLocale): SupportedLocale {
  const locale = isSupportedLocale(initial) ? initial : resolveInitialLocale()
  getDefaultState().value = locale
  applyDocumentSeo(locale)
  replaceLocalePath(locale)
  return locale
}

export function setLocale(next: SupportedLocale): void {
  commitLocale(getDefaultState(), next, true)
}

export function useLocale(): LocaleContext {
  const injected = hasInjectionContext() ? inject(LOCALE_INJECTION_KEY, null) : null
  return injected ?? getDefaultContext()
}
