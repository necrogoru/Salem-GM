<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import SalBadge from '@/components/sal-ui/SalBadge.vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalCard from '@/components/sal-ui/SalCard.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import { useLocale } from '@/composables/game/useLocale'
import { getAvatarNumber } from '@/data/characters'
import { playAmbient, playCue, stopNarration, type AudioCueId } from '@/services/audioService'
import { useGameStore } from '@/stores/gameStore'
import type { CharacterId, GameErrorKey, GamePhase } from '@/types/game'

const CONSTABLE_TIMER_SECONDS = 12

const gameStore = useGameStore()
const { messages, translateError } = useLocale()

const isNarrating = ref(false)
const activeCue = ref<AudioCueId | null>(null)
const selectionErrorKey = ref<GameErrorKey | null>(null)
const constableSecondsLeft = ref(CONSTABLE_TIMER_SECONDS)
let constableIntervalId: ReturnType<typeof setInterval> | null = null
let playbackGeneration = 0
let isDisposed = false

const selectionError = computed(() =>
  selectionErrorKey.value ? translateError(selectionErrorKey.value) : null
)

const constableTimerLabel = computed(() => {
  if (isNarrating.value) {
    return messages.value.night.constableWaiting(constableSecondsLeft.value)
  }
  return messages.value.night.constableAdvancing(constableSecondsLeft.value)
})

function getAvatarLabel(characterId: CharacterId): string {
  return messages.value.common.avatarLabel(getAvatarNumber(characterId))
}

const isNightOpen = computed(
  () =>
    gameStore.phase === 'night-witches' ||
    gameStore.phase === 'night-constable' ||
    gameStore.phase === 'night-confession'
)

const modalTitle = computed(() => {
  if (gameStore.phase === 'night-witches') {
    return messages.value.night.witchesTitle(gameStore.nightNumber)
  }
  if (gameStore.phase === 'night-constable') {
    return messages.value.night.constableTitle(gameStore.nightNumber)
  }
  return messages.value.night.confessionTitle(gameStore.nightNumber)
})

function getNightCue(phase: GamePhase): AudioCueId | null {
  if (phase === 'night-witches') return 'night-witches'
  if (phase === 'night-constable') return 'night-constable'
  if (phase === 'night-confession') return 'night-confession'
  return null
}

async function playStepCue(cueId: AudioCueId): Promise<void> {
  const generation = ++playbackGeneration
  activeCue.value = cueId
  isNarrating.value = true
  try {
    await playCue(cueId)
  } catch {
    // Audio playback failure must not block narration state or phase timer.
  } finally {
    if (generation === playbackGeneration) {
      isNarrating.value = false
      if (
        cueId === 'night-constable' &&
        !isDisposed &&
        gameStore.phase === 'night-constable' &&
        constableIntervalId === null
      ) {
        startConstableTimer()
      }
    }
  }
}

async function replayCue(): Promise<void> {
  if (!activeCue.value) return
  await playStepCue(activeCue.value)
}

function stopAudio(): void {
  playbackGeneration += 1
  stopNarration()
  isNarrating.value = false
}

function handleSelectTarget(playerId: string): void {
  const result = gameStore.selectNightTarget(playerId)
  if (!result.ok) {
    selectionErrorKey.value = result.error ?? null
    return
  }
  selectionErrorKey.value = null
}

function handleAdvance(): void {
  const result = gameStore.advanceNightStep()
  if (!result.ok) {
    selectionErrorKey.value = result.error ?? 'selectWitchTargetBeforeContinue'
    return
  }
  selectionErrorKey.value = null
}

function stopConstableTimer(): void {
  if (constableIntervalId !== null) {
    clearInterval(constableIntervalId)
    constableIntervalId = null
  }
}

function startConstableTimer(): void {
  stopConstableTimer()
  constableSecondsLeft.value = CONSTABLE_TIMER_SECONDS
  constableIntervalId = setInterval(() => {
    if (constableSecondsLeft.value > 1) {
      constableSecondsLeft.value -= 1
      return
    }
    stopConstableTimer()
    constableSecondsLeft.value = 0
    if (gameStore.phase === 'night-constable') {
      handleAdvance()
    }
  }, 1000)
}

watch(
  () => gameStore.phase,
  (phase, previousPhase) => {
    selectionErrorKey.value = null
    stopConstableTimer()
    if (phase === 'night-constable') {
      constableSecondsLeft.value = CONSTABLE_TIMER_SECONDS
    }

    const cue = getNightCue(phase)
    if (cue) {
      if (phase === 'night-witches' && previousPhase !== 'night-witches') {
        playAmbient('night')
      }
      void playStepCue(cue)
      return
    }

    if (previousPhase && getNightCue(previousPhase)) {
      stopAudio()
    }
  },
  { immediate: true }
)

onScopeDispose(() => {
  isDisposed = true
  stopAudio()
  stopConstableTimer()
})
</script>

<template>
  <SalModal
    :key="gameStore.phase"
    :open="isNightOpen"
    :closable="false"
    :title="modalTitle"
    manage-focus>
    <div class="night-flow">
      <div class="night-flow__audio-bar">
        <div class="night-flow__audio-status">
          <span
            :class="['night-flow__audio-dot', { 'is-live': isNarrating }]"
            aria-hidden="true" />

          <SalBadge
            :tone="isNarrating ? 'accent' : 'neutral'"
            size="sm">
            {{ isNarrating ? messages.audio.speaking : messages.audio.paused }}
          </SalBadge>
        </div>

        <SalButton
          variant="ghost"
          size="sm"
          @click="replayCue">
          {{ messages.audio.replay }}
        </SalButton>
      </div>

      <SalCard
        variant="elevated"
        padding="sm">
        <p
          v-if="gameStore.phase === 'night-witches'"
          class="night-flow__intro">
          {{ messages.night.witchesIntro }}
        </p>

        <p
          v-else-if="gameStore.phase === 'night-constable'"
          class="night-flow__intro">
          {{ messages.night.constableIntro }}
        </p>

        <p
          v-else
          class="night-flow__intro">
          {{ messages.night.confessionIntro }}
        </p>
      </SalCard>

      <div
        v-if="gameStore.phase === 'night-witches'"
        class="night-flow__target-section">
        <p class="night-flow__target-label">
          {{ messages.night.targetPrompt }}
        </p>

        <div class="night-flow__targets">
          <button
            v-for="player in gameStore.alivePlayers"
            :key="player.id"
            type="button"
            :data-testid="`night-target-option-${player.id}`"
            :aria-pressed="gameStore.nightTargetId === player.id"
            :class="[
              'night-flow__target-option',
              { 'is-selected': gameStore.nightTargetId === player.id }
            ]"
            @click="handleSelectTarget(player.id)">
            <span class="night-flow__target-name">{{ player.name }}</span>

            <span class="night-flow__target-avatar">
              {{ getAvatarLabel(player.characterId) }}
            </span>
          </button>
        </div>

        <p
          v-if="selectionError"
          role="alert"
          class="night-flow__error">
          {{ selectionError }}
        </p>
      </div>
    </div>

    <template #footer>
      <SalButton
        v-if="gameStore.phase === 'night-witches'"
        variant="primary"
        size="lg"
        block
        data-testid="night-witches-next"
        @click="handleAdvance">
        {{ messages.night.next }}
      </SalButton>

      <SalBadge
        v-else-if="gameStore.phase === 'night-constable'"
        tone="accent"
        size="md"
        data-testid="night-constable-timer">
        {{ constableTimerLabel }}
      </SalBadge>

      <SalButton
        v-else
        variant="primary"
        size="lg"
        block
        data-testid="night-reveal-button"
        @click="handleAdvance">
        {{ messages.night.reveal }}
      </SalButton>
    </template>
  </SalModal>
</template>

<style scoped>
.night-flow {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-3);
}

.night-flow__audio-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-2);
  padding: var(--sal-space-2) var(--sal-space-3);
  background-color: var(--sal-surface-panel);
  border: var(--sal-border-width-thin) solid var(--sal-border-hud);
  border-radius: var(--sal-radius-sm);
  box-shadow: var(--sal-shadow-bevel);
}

.night-flow__audio-status {
  display: inline-flex;
  align-items: center;
  gap: var(--sal-space-2);
}

.night-flow__audio-dot {
  width: var(--sal-space-2);
  height: var(--sal-space-2);
  border-radius: var(--sal-radius-pixel);
  background-color: var(--sal-text-muted);
  flex-shrink: 0;
}

.night-flow__audio-dot.is-live {
  background-color: var(--sal-telemetry-live);
  animation: sal-audio-pulse 900ms steps(2, end) infinite;
}

.night-flow__ready {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sal-space-2);
}

.night-flow__intro {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  color: var(--sal-text-secondary);
  line-height: 1.45;
}

.night-flow__target-section {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.night-flow__target-label {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  font-weight: var(--sal-font-weight-semibold);
  letter-spacing: var(--sal-tracking-hud);
  text-transform: uppercase;
  color: var(--sal-text-secondary);
}

.night-flow__targets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--sal-space-2);
}

.night-flow__target-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sal-space-1);
  padding: var(--sal-space-2) var(--sal-space-3);
  border: var(--sal-border-width-step) solid var(--sal-border-hud);
  border-radius: var(--sal-radius-pixel);
  background-color: var(--sal-surface-elevated);
  box-shadow: var(--sal-shadow-bevel), var(--sal-shadow-pixel-sm);
  color: var(--sal-text-primary);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--sal-transition-instant),
    border-color var(--sal-transition-instant);
}

.night-flow__target-option:hover {
  background-color: var(--sal-surface-hover);
  border-color: var(--sal-accent-primary);
}

.night-flow__target-option:focus-visible {
  outline: var(--sal-focus-ring);
  outline-offset: var(--sal-focus-offset);
}

.night-flow__target-option.is-selected {
  background-color: var(--sal-accent-soft);
  border-color: var(--sal-accent-primary);
}

.night-flow__target-name {
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-sm);
  font-weight: var(--sal-font-weight-bold);
  color: var(--sal-text-primary);
}

.night-flow__target-avatar {
  font-size: var(--sal-font-size-xs);
  color: var(--sal-text-secondary);
}

.night-flow__error {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  color: var(--sal-danger-text);
}

@keyframes sal-audio-pulse {
  from {
    opacity: 0.45;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .night-flow__audio-dot.is-live {
    animation: none;
  }
}
</style>
