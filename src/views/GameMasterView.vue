<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, watch } from 'vue'
import LobbyInformation from '@/components/lobby/LobbyInformation.vue'
import PlayerRegistration from '@/components/lobby/PlayerRegistration.vue'
import GameRulesModal from '@/components/lobby/GameRulesModal.vue'
import GameSettingsDialog from '@/components/lobby/GameSettingsDialog.vue'
import DawnSetupModal from '@/components/night/DawnSetupModal.vue'
import NightFlowModal from '@/components/night/NightFlowModal.vue'
import RevealModal from '@/components/night/RevealModal.vue'
import SalBadge from '@/components/sal-ui/SalBadge.vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalCard from '@/components/sal-ui/SalCard.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import GameStartTransition from '@/components/village/GameStartTransition.vue'
import IsometricSalemBackdrop from '@/components/village/IsometricSalemBackdrop.vue'
import MiniatureVillage from '@/components/village/MiniatureVillage.vue'
import VictoryDialog from '@/components/village/VictoryDialog.vue'
import VictoryResult from '@/components/village/VictoryResult.vue'
import { useFullscreen } from '@/composables/game/useFullscreen'
import { useLocale } from '@/composables/game/useLocale'
import { useWelcomePreference } from '@/composables/game/useWelcomePreference'
import { useWitchLaughter } from '@/composables/game/useWitchLaughter'
import {
  isMuted,
  playAmbient,
  playCue,
  playSfx,
  stopAmbient,
  stopNarration,
  toggleMute,
  type AmbientTrackId,
  type SfxId
} from '@/services/audioService'
import {
  isWakeLockActive,
  isWakeLockSupported,
  releaseWakeLock,
  requestWakeLock
} from '@/services/wakeLockService'
import { useGameStore } from '@/stores/gameStore'
import type { GamePhase } from '@/types/game'

const store = useGameStore()
onMounted(() => {
  store.restore()
})
const { messages } = useLocale()
const { welcomeEnabled } = useWelcomePreference()
const {
  isFullscreen,
  isSupported: fullscreenSupported,
  toggleFullscreen
} = useFullscreen()

const muted = ref(isMuted())
const {
  enabled: witchVoiceEnabled,
  status: witchVoiceStatus,
  progress: witchVoiceProgress,
  error: witchVoiceError,
  heard: witchVoiceHeard,
  target: witchVoiceTarget,
  word: witchVoiceWord
} = useWitchLaughter(muted)
const wakeLockActive = ref(false)
const wakeLockSupported = ref(false)

const isSettingsOpen = ref(false)
const isRulesOpen = ref(false)
const isStartTransitionOpen = ref(false)
const isRestartOpen = ref(false)
const isRestartReview = ref(false)
const isVictoryOpen = ref(false)
const panel = ref<HTMLElement | null>(null)

const isActiveGameplay = computed(() => store.phase !== 'lobby')

const victory = computed(() =>
  store.phase === 'victory-villagers' || store.phase === 'victory-witches' ? store.phase : null
)

const phaseLabel = computed(() => {
  const map: Record<GamePhase, string> = {
    lobby: messages.value.phases.lobby,
    gathering: messages.value.phases.gathering,
    dawn: messages.value.phases.dawn,
    day: messages.value.phases.day,
    'night-witches': messages.value.phases.night(store.nightNumber),
    'night-constable': messages.value.phases.night(store.nightNumber),
    'night-confession': messages.value.phases.night(store.nightNumber),
    reveal: messages.value.phases.reveal(store.nightNumber),
    'victory-villagers': messages.value.phases.gameOver,
    'victory-witches': messages.value.phases.gameOver
  }
  return map[store.phase]
})

const phaseTone = computed<'neutral' | 'accent' | 'danger' | 'success' | 'warning'>(() => {
  switch (store.phase) {
    case 'gathering':
    case 'dawn':
      return 'warning'
    case 'day':
    case 'victory-villagers':
      return 'accent'
    case 'night-witches':
    case 'night-constable':
    case 'night-confession':
    case 'reveal':
    case 'victory-witches':
      return 'danger'
    default:
      return 'neutral'
  }
})

const wakeLockLabel = computed(() => {
  if (wakeLockActive.value) return messages.value.header.wakeActive
  if (!wakeLockSupported.value) return messages.value.header.wakeUnsupported
  return isActiveGameplay.value
    ? messages.value.header.wakeStandard
    : messages.value.header.wakeStandby
})

const wakeLockTone = computed(() => (wakeLockActive.value ? 'success' : 'neutral'))

function getAmbientTrackForPhase(phase: GamePhase): AmbientTrackId {
  if (phase === 'gathering') return 'welcome'
  if (
    phase === 'dawn' ||
    phase === 'night-witches' ||
    phase === 'night-constable' ||
    phase === 'night-confession' ||
    phase === 'reveal' ||
    phase === 'victory-witches'
  ) {
    return 'night'
  }
  return 'day'
}

function getTransitionSfx(
  previousPhase: GamePhase | undefined,
  nextPhase: GamePhase
): SfxId | null {
  if (!previousPhase || previousPhase === nextPhase) return null
  if (previousPhase === 'lobby' && nextPhase === 'gathering') return 'start'
  if (previousPhase === 'gathering' && nextPhase === 'dawn') return 'dawn'
  if (nextPhase === 'day') return 'day'
  if (previousPhase === 'day' && nextPhase === 'night-witches') return 'night'
  if (previousPhase === 'night-confession' && nextPhase === 'reveal') return 'reveal'
  return null
}

function syncWakeLockState(): void {
  wakeLockActive.value = isWakeLockActive()
}

const audioEnabled = computed({
  get: () => !muted.value,
  set: (enabled: boolean) => {
    if (enabled === !muted.value) return
    muted.value = toggleMute()
  }
})

const witchVoicePercent = computed(() =>
  witchVoiceProgress.value === null ? null : Math.round(witchVoiceProgress.value * 100)
)

const witchVoiceTone = computed<'neutral' | 'accent' | 'danger' | 'success' | 'warning'>(() => {
  switch (witchVoiceStatus.value) {
    case 'listening':
      return 'success'
    case 'cooldown':
      return 'accent'
    case 'fallback':
      return 'warning'
    default:
      return 'neutral'
  }
})

const witchVoiceBadge = computed(() => {
  switch (witchVoiceStatus.value) {
    case 'listening':
      return messages.value.gameMaster.witchVoiceBadgeListening
    case 'cooldown':
      return messages.value.gameMaster.witchVoiceBadgeLaughing
    case 'paused':
      return messages.value.gameMaster.witchVoiceBadgePaused
    case 'fallback':
      return messages.value.gameMaster.witchVoiceBadgeFallback
    default:
      return messages.value.gameMaster.witchVoiceBadgePreparing
  }
})

const witchVoiceText = computed(() => {
  const master = messages.value.gameMaster
  switch (witchVoiceStatus.value) {
    case 'listening':
      return master.witchVoiceListening(
        witchVoiceWord.value,
        witchVoiceHeard.value,
        witchVoiceTarget.value
      )
    case 'cooldown':
      return master.witchVoiceLaughing
    case 'paused':
      return master.witchVoicePaused
    case 'fallback':
      return master.witchVoiceFallback
    case 'loading':
      return master.witchVoiceDownloading(witchVoicePercent.value)
    default:
      return master.witchVoiceStarting
  }
})

async function openRulesFromSettings(): Promise<void> {
  isSettingsOpen.value = false
  await nextTick()
  isRulesOpen.value = true
}

function handleStartDawn(): void {
  store.startDawn()
}

function handleStartNight(): void {
  store.startNight()
}

function handleSetPlayerAlive(playerId: string, alive: boolean): void {
  store.setPlayerAlive(playerId, alive)
}

async function handleRestart(keepPlayers: boolean): Promise<void> {
  isRestartOpen.value = false
  isRestartReview.value = keepPlayers
  isStartTransitionOpen.value = false
  stopNarration()
  if (keepPlayers) store.restartWithPlayers()
  else store.resetGame()
  void releaseWakeLock().then(syncWakeLockState)
  await focusPanelHeading()
}

async function focusPanelHeading(): Promise<void> {
  await nextTick()
  panel.value?.querySelector<HTMLElement>('h2')?.focus()
}

function handlePhaseChange(
  phase: GamePhase,
  previousPhase: GamePhase | undefined
): void {
  const wasActive = previousPhase !== undefined && previousPhase !== 'lobby'
  const nowActive = phase !== 'lobby'

  if (nowActive && !wasActive) {
    void requestWakeLock().then(syncWakeLockState)
  } else if (!nowActive && wasActive) {
    void releaseWakeLock().then(syncWakeLockState)
  }

  if (phase === 'gathering' && previousPhase === 'lobby') {
    isStartTransitionOpen.value = true
  } else if (phase !== 'gathering') {
    isStartTransitionOpen.value = false
  }

  playAmbient(getAmbientTrackForPhase(phase))

  const sfx = getTransitionSfx(previousPhase, phase)
  if (sfx) {
    playSfx(sfx)
  }
  if (phase === 'gathering' && previousPhase === 'lobby' && welcomeEnabled.value && !isMuted()) {
    welcomeEnabled.value = false
    void playCue('welcome')
  }
}

let stopPhaseWatch: (() => void) | undefined
let effectsStarted = false

function startPhaseEffects(): void {
  if (effectsStarted) return
  effectsStarted = true
  const initialPhase = store.phase
  playAmbient(getAmbientTrackForPhase(initialPhase))
  if (initialPhase !== 'lobby') {
    void requestWakeLock().then(syncWakeLockState)
  }
  stopPhaseWatch = watch(() => store.phase, handlePhaseChange)
}

onMounted(() => {
  wakeLockSupported.value = isWakeLockSupported()
  syncWakeLockState()
  startPhaseEffects()
})

onScopeDispose(() => {
  stopPhaseWatch?.()
  if (!effectsStarted) return
  stopNarration()
  stopAmbient()
  void releaseWakeLock()
})
</script>

<template>
  <IsometricSalemBackdrop :phase="store.phase" />

  <section class="game-master">
    <header class="game-master__header">
      <div class="game-master__brand">
        <img
          class="game-master__brand-moon"
          :src="'/moon.svg'"
          alt="">

        <h1 class="game-master__title">
          {{ messages.app.title }}
        </h1>

        <SalBadge
          :tone="phaseTone"
          size="sm">
          {{ phaseLabel }}
        </SalBadge>
      </div>

      <div class="game-master__controls">
        <SalBadge
          v-if="store.players.length > 0"
          tone="neutral"
          size="sm">
          {{ messages.common.playersCount(store.players.length) }}
        </SalBadge>

        <SalBadge
          :tone="wakeLockTone"
          size="sm"
          data-testid="wake-lock-indicator">
          {{ wakeLockLabel }}
        </SalBadge>

        <SalButton
          v-if="fullscreenSupported"
          variant="ghost"
          size="sm"
          :aria-pressed="isFullscreen"
          :aria-label="isFullscreen ? messages.header.exitFullscreen : messages.header.enterFullscreen"
          :title="isFullscreen ? messages.header.exitFullscreen : messages.header.enterFullscreen"
          data-testid="fullscreen-toggle"
          @click="toggleFullscreen">
          <svg
            v-if="isFullscreen"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            <polyline points="4 14 10 14 10 20" />

            <polyline points="20 10 14 10 14 4" />

            <line
              x1="14"
              y1="10"
              x2="21"
              y2="3" />

            <line
              x1="3"
              y1="21"
              x2="10"
              y2="14" />
          </svg>

          <svg
            v-else
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            <polyline points="15 3 21 3 21 9" />

            <polyline points="9 21 3 21 3 15" />

            <line
              x1="21"
              y1="3"
              x2="14"
              y2="10" />

            <line
              x1="3"
              y1="21"
              x2="10"
              y2="14" />
          </svg>
        </SalButton>

        <SalButton
          variant="ghost"
          size="md"
          :aria-label="messages.settings.title"
          :title="messages.settings.title"
          data-testid="settings-button"
          @click="isSettingsOpen = true">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r="3" />

            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </SalButton>
      </div>
    </header>

    <div class="game-master__workspace">
      <div class="game-master__stage">
        <MiniatureVillage
          :players="store.players"
          :phase="store.phase"
          @set-player-alive="handleSetPlayerAlive" />

        <div
          v-if="store.phase === 'gathering'"
          class="game-master__stage-count">
          <SalBadge
            tone="accent"
            data-testid="village-players-count">
            {{ messages.common.playersCount(store.players.length) }}
          </SalBadge>
        </div>
      </div>

      <div
        ref="panel"
        class="game-master__panel">
        <div
          v-if="store.phase === 'lobby'"
          class="game-master__lobby">
          <PlayerRegistration
            v-model:welcome-enabled="welcomeEnabled"
            :review="isRestartReview" />

          <LobbyInformation />
        </div>

        <SalCard
          v-else-if="store.phase === 'gathering'"
          variant="elevated"
          data-testid="gathering-card">
          <template #header>
            <h2 class="game-master__section-title">
              {{ messages.gameMaster.gatheringTitle }}
            </h2>
          </template>

          <div class="game-master__gathering-body">
            <p class="game-master__hint">
              {{ messages.gameMaster.gatheringHint }}
            </p>

            <SalButton
              variant="primary"
              size="lg"
              block
              data-testid="start-dawn-button"
              @click="handleStartDawn">
              {{ messages.gameMaster.startDawn }}
            </SalButton>
          </div>

          <template #footer>
            <SalButton
              variant="ghost"
              size="sm"
              data-testid="new-game-button"
              @click="isRestartOpen = true">
              {{ messages.gameMaster.newGame }}
            </SalButton>
          </template>
        </SalCard>

        <SalCard
          v-else-if="store.phase === 'day'"
          variant="elevated">
          <template #header>
            <div class="game-master__day-header">
              <h2 class="game-master__section-title">
                {{ messages.gameMaster.dayTitle }}
              </h2>

              <SalBadge tone="neutral">
                {{ messages.common.playersCount(store.players.length) }}
              </SalBadge>
            </div>
          </template>

          <div class="game-master__day-body">
            <div class="game-master__day-copy">
              <p class="game-master__hint">
                {{ messages.gameMaster.dayHint }}
              </p>

              <div
                v-if="witchVoiceEnabled"
                class="game-master__voice-status"
                role="status"
                data-testid="witch-voice-status">
                <SalBadge
                  size="sm"
                  :tone="witchVoiceTone"
                  data-testid="witch-voice-badge">
                  {{ witchVoiceBadge }}
                </SalBadge>

                <span
                  class="game-master__voice-text"
                  data-testid="witch-voice-text">
                  {{ witchVoiceText }}
                </span>
              </div>
            </div>

            <SalButton
              variant="primary"
              size="lg"
              block
              data-testid="start-night-button"
              @click="handleStartNight">
              {{ messages.gameMaster.startNight }}
            </SalButton>

            <SalButton
              variant="secondary"
              size="lg"
              block
              data-testid="declare-victory-button"
              @click="isVictoryOpen = true">
              {{ messages.gameMaster.declareVictory }}
            </SalButton>
          </div>

          <template #footer>
            <SalButton
              variant="ghost"
              size="sm"
              data-testid="new-game-button"
              @click="isRestartOpen = true">
              {{ messages.gameMaster.newGame }}
            </SalButton>
          </template>
        </SalCard>

        <VictoryResult
          v-else-if="victory"
          :outcome="victory"
          @restart="isRestartOpen = true" />

        <SalCard
          v-else
          variant="default">
          <template #header>
            <div class="game-master__day-header">
              <h2 class="game-master__section-title">
                {{ phaseLabel }}
              </h2>

              <SalBadge :tone="phaseTone">
                {{ messages.gameMaster.inProgressBadge }}
              </SalBadge>
            </div>
          </template>

          <p class="game-master__hint">
            {{ messages.gameMaster.inProgressHint }}
          </p>
        </SalCard>
      </div>
    </div>

    <SalModal
      v-model:open="isRestartOpen"
      :title="messages.gameMaster.restartTitle"
      size="lg"
      manage-focus>
      <p>{{ messages.gameMaster.restartReviewHint }}</p>

      <p>{{ messages.gameMaster.restartDiscardHint }}</p>

      <template #footer>
        <div class="game-master__restart-actions">
          <SalButton
            variant="primary"
            size="lg"
            block
            data-testid="restart-review"
            @click="handleRestart(true)">
            {{ messages.gameMaster.restartReviewAction }}
          </SalButton>

          <SalButton
            variant="secondary"
            size="lg"
            block
            data-testid="restart-empty"
            @click="handleRestart(false)">
            {{ messages.gameMaster.restartEmptyAction }}
          </SalButton>
        </div>
      </template>
    </SalModal>

    <VictoryDialog
      v-model:open="isVictoryOpen"
      @declared="focusPanelHeading" />

    <DawnSetupModal />

    <NightFlowModal />

    <RevealModal />

    <GameStartTransition v-model:open="isStartTransitionOpen" />

    <GameSettingsDialog
      v-model:open="isSettingsOpen"
      v-model:audio-enabled="audioEnabled"
      v-model:witch-voice-enabled="witchVoiceEnabled"
      :witch-voice-status="witchVoiceStatus"
      :witch-voice-progress="witchVoiceProgress"
      :witch-voice-error="witchVoiceError"
      @open-guide="openRulesFromSettings" />

    <GameRulesModal v-model:open="isRulesOpen" />
  </section>
</template>

<style scoped>
.game-master__restart-actions {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
  width: 100%;
}

.game-master {
  position: relative;
  z-index: var(--sal-z-shell);
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-4);
}

.game-master__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-3);
  flex-wrap: wrap;
  padding: var(--sal-space-3) var(--sal-space-4);
  background-color: var(--sal-surface-glass);
  border: var(--sal-border-width-step) solid var(--sal-border-hud);
  border-radius: var(--sal-radius-sm);
  box-shadow: var(--sal-shadow-bevel), var(--sal-shadow-pixel-sm);
}

.game-master__brand {
  display: flex;
  align-items: center;
  gap: var(--sal-space-2);
  flex-wrap: wrap;
}

.game-master__brand-moon {
  width: var(--sal-space-4);
  height: var(--sal-space-4);
  flex-shrink: 0;
}

.game-master__title {
  margin: 0;
  font-family: var(--sal-font-display);
  font-size: var(--sal-font-size-xl);
  font-weight: var(--sal-font-weight-bold);
  letter-spacing: var(--sal-tracking-tight);
  color: var(--sal-text-primary);
}

.game-master__controls {
  display: flex;
  align-items: center;
  gap: var(--sal-space-2);
  flex-wrap: wrap;
}

.game-master__workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sal-space-4);
  align-items: start;
}

.game-master__stage,
.game-master__panel {
  min-width: 0;
}

.game-master__stage {
  position: relative;
}

.game-master__stage-count {
  position: absolute;
  top: var(--sal-space-2);
  left: var(--sal-space-2);
  z-index: 2;
}

.game-master__lobby {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-4);
}

@media (min-width: 900px) {
  .game-master__workspace {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr);
    gap: var(--sal-space-5);
  }

  .game-master__stage {
    position: sticky;
    top: var(--sal-space-4);
  }
}

.game-master__day-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-2);
}

.game-master__section-title {
  margin: 0;
  font-family: var(--sal-font-display);
  font-size: var(--sal-font-size-lg);
  font-weight: var(--sal-font-weight-bold);
}

.game-master__day-body,
.game-master__gathering-body {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-4);
}

.game-master__day-copy {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.game-master__hint {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  color: var(--sal-text-secondary);
  line-height: 1.45;
}

.game-master__voice-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sal-space-2);
}

.game-master__voice-text {
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  line-height: 1.4;
  color: var(--sal-text-secondary);
  text-align: left;
}
</style>
