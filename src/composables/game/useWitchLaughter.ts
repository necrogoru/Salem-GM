import {
  computed,
  onMounted,
  onScopeDispose,
  readonly,
  ref,
  watch,
  type Ref
} from 'vue'
import { useLocale } from '@/composables/game/useLocale'
import type { SupportedLocale } from '@/locales/types'
import { playSfx } from '@/services/audioService'
import {
  isMicrophoneSupported,
  startMicrophone,
  type MicrophoneCapture
} from '@/services/microphoneService'
import {
  createTinyAsrClient,
  isTinyAsrSupported,
  type TinyAsrClient
} from '@/services/tinyAsrService'
import { useGameStore } from '@/stores/gameStore'
import type {
  WitchVoiceError,
  WitchVoiceExperiment,
  WitchVoiceStatus
} from '@/types/witchVoice'

export type { WitchVoiceExperiment } from '@/types/witchVoice'

const MIN_LAUGH_DELAY_MS = 120_000
const MAX_LAUGH_DELAY_MS = 300_000
export const WITCH_VOICE_STORAGE_KEY = 'salem-witch-voice-experiment'
export const WITCH_LAUGH_COOLDOWN_MS = 5_500

const TARGET_WORDS: Record<SupportedLocale, ReadonlySet<string>> = {
  en: new Set(['witch', 'witches']),
  es: new Set(['bruja', 'brujas']),
  de: new Set(['hexe', 'hexen'])
}

const DISPLAY_WORDS: Record<SupportedLocale, string> = {
  en: 'witch',
  es: 'bruja',
  de: 'Hexe'
}

function readPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(WITCH_VOICE_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writePreference(value: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(WITCH_VOICE_STORAGE_KEY, String(value))
  } catch {
    // Keep the preference in memory when storage is unavailable.
  }
}

function drawTarget(): number {
  return Math.min(6, 3 + Math.floor(Math.random() * 4))
}

function countHits(words: readonly string[], locale: SupportedLocale): number {
  const targets = TARGET_WORDS[locale]
  let hits = 0
  for (const word of words) {
    const token = word.toLowerCase().replace(/[^\p{L}]/gu, '')
    if (targets.has(token)) hits += 1
  }
  return hits
}

export function useWitchLaughter(muted: Readonly<Ref<boolean>>): WitchVoiceExperiment {
  const store = useGameStore()
  const { locale } = useLocale()

  const enabledState = ref(false)
  const status = ref<WitchVoiceStatus>('off')
  const progress = ref<number | null>(null)
  const error = ref<WitchVoiceError | null>(null)
  const heard = ref(0)
  const target = ref(0)
  const word = computed(() => DISPLAY_WORDS[locale.value])

  let mounted = false
  let client: TinyAsrClient | null = null
  let preparedLocale: SupportedLocale | null = null
  let microphone: MicrophoneCapture | null = null
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  let cooldownTimer: ReturnType<typeof setTimeout> | undefined
  let fallbackStopLaugh: (() => void) | undefined
  let experimentStopLaugh: (() => void) | undefined
  let prepareGeneration = 0
  let sessionGeneration = 0
  let stopTimerWatch: (() => void) | undefined
  let stopPhaseWatch: (() => void) | undefined
  let stopLocaleWatch: (() => void) | undefined

  function isAudibleDay(): boolean {
    return store.phase === 'day' && !muted.value
  }

  function scheduleFallbackLaugh(): void {
    const delay = MIN_LAUGH_DELAY_MS + Math.random() * (MAX_LAUGH_DELAY_MS - MIN_LAUGH_DELAY_MS)
    fallbackTimer = setTimeout(() => {
      fallbackTimer = undefined
      fallbackStopLaugh = playSfx('witch-laugh')
      scheduleFallbackLaugh()
    }, delay)
  }

  function cancelFallbackLaugh(): void {
    clearTimeout(fallbackTimer)
    fallbackTimer = undefined
    fallbackStopLaugh?.()
    fallbackStopLaugh = undefined
  }

  function stopCooldown(): void {
    clearTimeout(cooldownTimer)
    cooldownTimer = undefined
  }

  function stopExperimentLaugh(): void {
    experimentStopLaugh?.()
    experimentStopLaugh = undefined
  }

  function stopSession(): void {
    sessionGeneration += 1
    microphone?.stop()
    microphone = null
    if (client) void client.stop().catch(() => undefined)
  }

  function disposeClient(): void {
    const current = client
    client = null
    preparedLocale = null
    if (!current) return
    void current.stop().catch(() => undefined)
    current.dispose()
  }

  function teardown(): void {
    prepareGeneration += 1
    sessionGeneration += 1
    stopCooldown()
    stopExperimentLaugh()
    microphone?.stop()
    microphone = null
    disposeClient()
  }

  function enterFallback(kind: WitchVoiceError): void {
    teardown()
    progress.value = null
    heard.value = 0
    error.value = kind
    status.value = 'fallback'
  }

  function stopExperiment(): void {
    teardown()
    progress.value = null
    error.value = null
    heard.value = 0
    target.value = 0
    status.value = 'off'
  }

  function triggerLaugh(): void {
    stopSession()
    status.value = 'cooldown'
    stopCooldown()
    stopExperimentLaugh()
    experimentStopLaugh = playSfx('witch-laugh')
    cooldownTimer = setTimeout(finishCooldown, WITCH_LAUGH_COOLDOWN_MS)
  }

  function finishCooldown(): void {
    cooldownTimer = undefined
    stopExperimentLaugh()
    heard.value = 0
    target.value = drawTarget()
    if (!enabledState.value || status.value !== 'cooldown') return
    if (isAudibleDay() && client && preparedLocale === locale.value) {
      status.value = 'ready'
      startListening()
      return
    }
    status.value = store.phase === 'day' ? 'paused' : 'ready'
  }

  function handleWords(words: readonly string[]): void {
    if (!enabledState.value || !isAudibleDay() || status.value !== 'listening') return
    if (preparedLocale !== locale.value) return
    let hits = countHits(words, locale.value)
    while (hits > 0 && heard.value < target.value) {
      heard.value += 1
      hits -= 1
      if (heard.value >= target.value) {
        triggerLaugh()
        return
      }
    }
  }

  function startListening(): void {
    if (!enabledState.value || !isAudibleDay()) return
    if (status.value !== 'ready' && status.value !== 'paused') return
    const currentClient = client
    if (!currentClient || preparedLocale !== locale.value) return
    const generation = (sessionGeneration += 1)
    const sessionLocale = locale.value
    const isCurrent = (): boolean =>
      generation === sessionGeneration &&
      status.value === 'starting' &&
      client === currentClient &&
      enabledState.value &&
      sessionLocale === locale.value &&
      isAudibleDay()
    status.value = 'starting'

    void (async () => {
      try {
        await currentClient.start()
      } catch {
        if (isCurrent()) enterFallback('model')
        return
      }
      if (!isCurrent()) return
      let capture: MicrophoneCapture
      try {
        capture = await startMicrophone((samples) => {
          if (status.value !== 'listening' || generation !== sessionGeneration) return
          if (client !== currentClient || !isAudibleDay()) return
          currentClient.pushAudio(samples)
        })
      } catch {
        if (isCurrent()) enterFallback('microphone')
        return
      }
      if (!isCurrent()) {
        capture.stop()
        return
      }
      microphone = capture
      status.value = 'listening'
    })()
  }

  function finishPreparation(prepared: SupportedLocale): void {
    preparedLocale = prepared
    progress.value = null
    if (isAudibleDay()) {
      status.value = 'ready'
      startListening()
      return
    }
    status.value = store.phase === 'day' ? 'paused' : 'ready'
  }

  function startExperiment(): void {
    teardown()
    progress.value = null
    error.value = null
    heard.value = 0
    target.value = drawTarget()
    if (!enabledState.value) {
      status.value = 'off'
      return
    }
    if (!isTinyAsrSupported() || !isMicrophoneSupported()) {
      error.value = 'unsupported'
      status.value = 'fallback'
      return
    }
    status.value = 'loading'
    progress.value = 0
    const generation = prepareGeneration
    const targetLocale = locale.value
    const created: TinyAsrClient = createTinyAsrClient({
      onWords: (words) => {
        if (client === created) handleWords(words)
      },
      onError: () => {
        if (client === created) enterFallback('model')
      }
    })
    client = created
    created
      .prepare(targetLocale, (update) => {
        if (generation !== prepareGeneration || client !== created) return
        progress.value =
          update.totalBytes && update.totalBytes > 0
            ? Math.min(1, Math.max(0, update.loadedBytes / update.totalBytes))
            : null
      })
      .then(() => {
        if (generation !== prepareGeneration || client !== created) return
        if (targetLocale !== locale.value) return
        finishPreparation(targetLocale)
      })
      .catch(() => {
        if (generation !== prepareGeneration || client !== created) return
        if (targetLocale !== locale.value) return
        enterFallback('model')
      })
  }

  function enterDay(): void {
    if (!enabledState.value) return
    heard.value = 0
    target.value = drawTarget()
    if (status.value !== 'ready' && status.value !== 'paused') return
    if (muted.value) {
      status.value = 'paused'
    } else {
      startListening()
    }
  }

  function leaveDay(): void {
    if (!enabledState.value) return
    heard.value = 0
    if (status.value === 'starting' || status.value === 'listening') {
      stopSession()
      status.value = 'ready'
    } else if (status.value === 'cooldown') {
      stopCooldown()
      stopExperimentLaugh()
      status.value = 'ready'
    } else if (status.value === 'paused') {
      status.value = 'ready'
    }
  }

  function muteDay(): void {
    if (!enabledState.value) return
    if (status.value === 'starting' || status.value === 'listening') {
      stopSession()
      status.value = 'paused'
    } else if (status.value === 'ready') {
      status.value = 'paused'
    } else if (status.value === 'cooldown') {
      stopCooldown()
      stopExperimentLaugh()
      heard.value = 0
      target.value = drawTarget()
      status.value = 'paused'
    }
  }

  function unmuteDay(): void {
    if (!enabledState.value) return
    if (status.value === 'paused' || status.value === 'ready') startListening()
  }

  function setupWatchers(): void {
    stopTimerWatch = watch(
      () =>
        isAudibleDay() &&
        !(enabledState.value && (status.value === 'listening' || status.value === 'cooldown')),
      (active) => {
        cancelFallbackLaugh()
        if (active) scheduleFallbackLaugh()
      },
      { immediate: true }
    )
    stopPhaseWatch = watch(
      [() => store.phase, muted],
      ([phase, isMuted], [previousPhase, wasMuted]) => {
        if (!enabledState.value) return
        if (previousPhase !== 'day' && phase === 'day') {
          enterDay()
        } else if (previousPhase === 'day' && phase !== 'day') {
          leaveDay()
        } else if (phase === 'day' && previousPhase === 'day' && wasMuted !== isMuted) {
          if (isMuted) muteDay()
          else unmuteDay()
        }
      }
    )
    stopLocaleWatch = watch(
      () => locale.value,
      () => {
        if (enabledState.value) startExperiment()
      }
    )
  }

  const enabled = computed<boolean>({
    get: () => enabledState.value,
    set: (value) => {
      const changed = value !== enabledState.value
      enabledState.value = value
      writePreference(value)
      if (!mounted || !changed) return
      if (value) startExperiment()
      else stopExperiment()
    }
  })

  onMounted(() => {
    mounted = true
    enabledState.value = readPreference()
    setupWatchers()
    if (enabledState.value) startExperiment()
  })

  onScopeDispose(() => {
    stopTimerWatch?.()
    stopPhaseWatch?.()
    stopLocaleWatch?.()
    cancelFallbackLaugh()
    teardown()
    mounted = false
  })

  return {
    enabled,
    status: readonly(status),
    progress: readonly(progress),
    error: readonly(error),
    heard: readonly(heard),
    target: readonly(target),
    word
  }
}
