<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import SalBadge from '@/components/sal-ui/SalBadge.vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalCard from '@/components/sal-ui/SalCard.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import VillagerSprite from '@/components/village/VillagerSprite.vue'
import { useLocale } from '@/composables/game/useLocale'
import { SALEM_CHARACTERS } from '@/data/characters'
import { playAmbient, playCue, stopNarration, type AudioCueId } from '@/services/audioService'
import { useGameStore } from '@/stores/gameStore'
import type { CharacterId, GameErrorKey, NightTargetFate } from '@/types/game'

const gameStore = useGameStore()
const { messages, translateError } = useLocale()

const isNarrating = ref(false)
const activeCue = ref<AudioCueId | null>(null)
const fateErrorKey = ref<GameErrorKey | null>(null)
let playbackGeneration = 0

const fateError = computed(() =>
  fateErrorKey.value ? translateError(fateErrorKey.value) : null
)

const characterNameById = new Map<CharacterId, string>(
  SALEM_CHARACTERS.map((character) => [character.id, character.name])
)

const isRevealOpen = computed(() => gameStore.phase === 'reveal')

const modalTitle = computed(() => messages.value.reveal.title(gameStore.nightNumber))

const targetPlayer = computed(() => gameStore.nightTargetPlayer)

const targetCharacterName = computed(() => {
  if (!targetPlayer.value) return ''
  return characterNameById.get(targetPlayer.value.characterId) ?? targetPlayer.value.characterId
})

const fateStatus = computed<{ tone: 'neutral' | 'success' | 'danger'; label: string }>(() => {
  if (gameStore.nightTargetFate === 'saved') {
    return { tone: 'success', label: messages.value.reveal.fateSavedBadge }
  }
  if (gameStore.nightTargetFate === 'died') {
    return { tone: 'danger', label: messages.value.reveal.fateDiedBadge }
  }
  return { tone: 'neutral', label: messages.value.reveal.fateUnmarkedBadge }
})

async function playRevealCue(cueId: AudioCueId): Promise<void> {
  const generation = ++playbackGeneration
  activeCue.value = cueId
  isNarrating.value = true
  try {
    await playCue(cueId)
  } finally {
    if (generation === playbackGeneration) {
      isNarrating.value = false
    }
  }
}

async function replayCue(): Promise<void> {
  if (!activeCue.value) return
  await playRevealCue(activeCue.value)
}

function stopAudio(): void {
  playbackGeneration += 1
  stopNarration()
  isNarrating.value = false
}

function handleMarkFate(fate: NightTargetFate): void {
  const previousFate = gameStore.nightTargetFate
  const result = gameStore.setNightTargetFate(fate)
  if (!result.ok) {
    fateErrorKey.value = result.error ?? null
    return
  }
  fateErrorKey.value = null
  if (fate === previousFate) return

  if (fate === 'died') {
    void playRevealCue('reveal-witch-history')
  } else if (activeCue.value === 'reveal-witch-history') {
    stopAudio()
    activeCue.value = 'reveal-night'
  }
}

function handleContinue(): void {
  stopAudio()
  const result = gameStore.proceedToDay()
  if (!result.ok) {
    fateErrorKey.value = result.error ?? null
    return
  }
  fateErrorKey.value = null
  if (gameStore.phase === 'day') {
    playAmbient('day')
  }
}

watch(
  () => gameStore.phase,
  (phase, previousPhase) => {
    fateErrorKey.value = null
    if (phase === 'reveal') {
      // A missing phase or the server-rendered lobby means a restored reveal:
      // a resolved fate is never announced again.
      const isRestore = previousPhase === undefined || previousPhase === 'lobby'
      if (isRestore && targetPlayer.value && gameStore.nightTargetFate !== null) {
        activeCue.value =
          gameStore.nightTargetFate === 'died' ? 'reveal-witch-history' : 'reveal-night'
        return
      }
      void playRevealCue('reveal-night')
      return
    }

    if (previousPhase === 'reveal') {
      stopAudio()
    }
  },
  { immediate: true }
)

onScopeDispose(() => {
  stopAudio()
})
</script>

<template>
  <SalModal
    :open="isRevealOpen"
    :closable="false"
    :title="modalTitle"
    manage-focus>
    <div class="reveal-modal">
      <div class="reveal-modal__audio-bar">
        <div class="reveal-modal__audio-status">
          <span
            :class="['reveal-modal__audio-dot', { 'is-live': isNarrating }]"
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
        padding="md">
        <div class="reveal-modal__outcome">
          <SalBadge
            tone="accent"
            size="md">
            {{ messages.reveal.outcomeBadge }}
          </SalBadge>

          <div
            v-if="targetPlayer"
            data-testid="reveal-target-card"
            class="reveal-modal__killed">
            <div class="reveal-modal__portrait">
              <VillagerSprite
                :character-id="targetPlayer.characterId"
                :alive="targetPlayer.alive"
                size="md" />
            </div>

            <div class="reveal-modal__target-info">
              <p class="reveal-modal__headline">
                {{ targetPlayer.name }}
              </p>

              <p class="reveal-modal__character">
                {{ targetCharacterName }}
              </p>
            </div>
          </div>

          <div
            v-else
            data-testid="reveal-target-card"
            class="reveal-modal__killed">
            <p class="reveal-modal__headline">
              {{ messages.reveal.noTarget }}
            </p>
          </div>

          <div
            v-if="targetPlayer"
            class="reveal-modal__fate">
            <div class="reveal-modal__fate-head">
              <p class="reveal-modal__fate-label">
                {{ messages.reveal.fateLabel }}
              </p>

              <SalBadge
                :tone="fateStatus.tone"
                size="sm"
                data-testid="reveal-fate-badge">
                {{ fateStatus.label }}
              </SalBadge>
            </div>

            <div class="reveal-modal__fate-actions">
              <SalButton
                variant="secondary"
                size="md"
                data-testid="reveal-fate-saved"
                :aria-pressed="gameStore.nightTargetFate === 'saved'"
                @click="handleMarkFate('saved')">
                {{ messages.reveal.markSaved }}
              </SalButton>

              <SalButton
                variant="danger"
                size="md"
                data-testid="reveal-fate-died"
                :aria-pressed="gameStore.nightTargetFate === 'died'"
                @click="handleMarkFate('died')">
                {{ messages.reveal.markDied }}
              </SalButton>
            </div>

            <p
              v-if="fateError"
              role="alert"
              data-testid="reveal-fate-error"
              class="reveal-modal__fate-error">
              {{ fateError }}
            </p>
          </div>

          <ul class="reveal-modal__rules">
            <li>
              {{ messages.reveal.rule1 }}
            </li>

            <li>
              {{ messages.reveal.rule2 }}
            </li>

            <li>
              {{ messages.reveal.rule3 }}
            </li>
          </ul>
        </div>
      </SalCard>
    </div>

    <template #footer>
      <SalButton
        variant="primary"
        size="lg"
        block
        data-testid="reveal-continue-button"
        @click="handleContinue">
        {{ messages.reveal.continueToDay }}
      </SalButton>
    </template>
  </SalModal>
</template>

<style scoped>
.reveal-modal {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-3);
}

.reveal-modal__audio-bar {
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

.reveal-modal__audio-status {
  display: inline-flex;
  align-items: center;
  gap: var(--sal-space-2);
}

.reveal-modal__audio-dot {
  width: var(--sal-space-2);
  height: var(--sal-space-2);
  border-radius: var(--sal-radius-pixel);
  background-color: var(--sal-text-muted);
  flex-shrink: 0;
}

.reveal-modal__audio-dot.is-live {
  background-color: var(--sal-telemetry-live);
  animation: sal-audio-pulse 900ms steps(2, end) infinite;
}

.reveal-modal__killed {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sal-space-3);
}

.reveal-modal__portrait {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: var(--sal-space-2);
  border: var(--sal-border-width-thin) solid var(--sal-border-hud);
  border-radius: var(--sal-radius-pixel);
  background-color: var(--sal-surface-inset);
  box-shadow: var(--sal-shadow-pixel-inset);
}

.reveal-modal__outcome {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sal-space-2);
  min-width: 0;
}

.reveal-modal__target-info {
  flex: 1 1 140px;
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-1);
  min-width: 0;
}

.reveal-modal__headline {
  margin: 0;
  font-family: var(--sal-font-display);
  font-size: var(--sal-font-size-md);
  font-weight: var(--sal-font-weight-bold);
  color: var(--sal-text-primary);
  overflow-wrap: anywhere;
}

.reveal-modal__character {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  color: var(--sal-text-secondary);
  overflow-wrap: anywhere;
}

.reveal-modal__rules {
  margin: 0;
  padding-left: var(--sal-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
  font-size: var(--sal-font-size-sm);
  color: var(--sal-text-secondary);
  line-height: 1.45;
}

.reveal-modal__fate {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
  padding-top: var(--sal-space-3);
  border-top: var(--sal-border-width-thin) solid var(--sal-border-subtle);
}

.reveal-modal__fate-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-2);
}

.reveal-modal__fate-label {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  letter-spacing: var(--sal-tracking-hud);
  text-transform: uppercase;
  color: var(--sal-text-secondary);
}

.reveal-modal__fate-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sal-space-2);
}

.reveal-modal__fate-error {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  color: var(--sal-danger-text);
  line-height: 1.45;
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
  .reveal-modal__audio-dot.is-live {
    animation: none;
  }
}
</style>
