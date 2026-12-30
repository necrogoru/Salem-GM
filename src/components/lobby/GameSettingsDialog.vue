<script setup lang="ts">
import { computed, useId } from 'vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import SalToggleButton from '@/components/sal-ui/SalToggleButton.vue'
import { useKofiWidget } from '@/composables/game/useKofiWidget'
import { useLocale } from '@/composables/game/useLocale'
import { LOCALE_OPTIONS } from '@/locales'
import type { WitchVoiceError, WitchVoiceStatus } from '@/types/witchVoice'

const open = defineModel<boolean>('open', { default: false })
const audioEnabled = defineModel<boolean>('audioEnabled', { required: true })
const witchVoiceEnabled = defineModel<boolean>('witchVoiceEnabled', { default: false })

const props = withDefaults(
  defineProps<{
    witchVoiceStatus?: WitchVoiceStatus
    witchVoiceProgress?: number | null
    witchVoiceError?: WitchVoiceError | null
  }>(),
  {
    witchVoiceStatus: 'off',
    witchVoiceProgress: null,
    witchVoiceError: null
  }
)

const emit = defineEmits<{
  'open-guide': []
}>()

const { locale, messages, setLocale } = useLocale()
const { isOpening, hasError, openKofiWidget } = useKofiWidget()
const languageHeadingId = useId()
const loadingPercent = computed(() =>
  props.witchVoiceProgress === null ? null : Math.round(props.witchVoiceProgress * 100)
)
const witchVoiceErrorMessage = computed(() =>
  props.witchVoiceError ? messages.value.settings.witchVoiceErrors[props.witchVoiceError] : null
)

async function handleOpenSupport(): Promise<void> {
  if (await openKofiWidget()) open.value = false
}
</script>

<template>
  <SalModal
    v-model:open="open"
    :title="messages.settings.title"
    manage-focus>
    <div class="game-settings">
      <div class="game-settings__language">
        <p
          :id="languageHeadingId"
          class="game-settings__label">
          {{ messages.settings.languageLabel }}
        </p>

        <div
          class="game-settings__language-list"
          role="group"
          :aria-labelledby="languageHeadingId">
          <SalButton
            v-for="option in LOCALE_OPTIONS"
            :key="option.code"
            variant="secondary"
            size="md"
            block
            :lang="option.code"
            :aria-pressed="locale === option.code"
            :data-testid="`locale-option-${option.code}`"
            @click="setLocale(option.code)">
            <svg
              v-if="locale === option.code"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>

            <span>{{ option.label }}</span>
          </SalButton>
        </div>
      </div>

      <div class="game-settings__sound">
        <span class="game-settings__sound-label">
          {{ messages.settings.soundLabel }}
        </span>

        <SalToggleButton
          v-model="audioEnabled"
          :label="messages.settings.soundToggleLabel"
          data-testid="mute-toggle" />
      </div>

      <div class="game-settings__experiment">
        <div class="game-settings__sound">
          <span class="game-settings__sound-label">
            {{ messages.settings.witchVoiceLabel }}
          </span>

          <SalToggleButton
            v-model="witchVoiceEnabled"
            :label="messages.settings.witchVoiceToggleLabel"
            data-testid="witch-voice-toggle" />
        </div>

        <p class="game-settings__hint">
          {{ messages.settings.witchVoiceHint }}
        </p>

        <p
          v-if="witchVoiceEnabled && witchVoiceErrorMessage"
          class="game-settings__support-error"
          role="alert"
          data-testid="witch-voice-settings-error">
          {{ witchVoiceErrorMessage }}
        </p>

        <p
          v-else-if="witchVoiceEnabled && witchVoiceStatus === 'loading'"
          class="game-settings__status"
          role="status"
          data-testid="witch-voice-settings-status">
          {{ messages.settings.witchVoiceLoading(loadingPercent) }}
        </p>

        <p
          v-else-if="witchVoiceEnabled"
          class="game-settings__status"
          role="status"
          data-testid="witch-voice-settings-status">
          {{ messages.settings.witchVoiceReady }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="game-settings__actions">
        <SalButton
          variant="secondary"
          size="md"
          block
          data-testid="rules-button"
          @click="emit('open-guide')">
          <svg
            width="16"
            height="16"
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
              r="10" />

            <line
              x1="12"
              y1="16"
              x2="12"
              y2="12" />

            <line
              x1="12"
              y1="8"
              x2="12.01"
              y2="8" />
          </svg>

          <span>{{ messages.settings.openGuide }}</span>
        </SalButton>

        <SalButton
          variant="secondary"
          size="md"
          block
          :disabled="isOpening"
          :aria-busy="isOpening"
          data-testid="kofi-support-button"
          @click="handleOpenSupport">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            <path d="M17 8h1a4 4 0 1 1 0 8h-1" />

            <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />

            <line
              x1="6"
              y1="2"
              x2="6"
              y2="4" />

            <line
              x1="10"
              y1="2"
              x2="10"
              y2="4" />

            <line
              x1="14"
              y1="2"
              x2="14"
              y2="4" />
          </svg>

          <span>{{ messages.support.openKofi }}</span>
        </SalButton>

        <p
          v-if="hasError"
          class="game-settings__support-error"
          role="alert">
          {{ messages.support.loadError }}
        </p>
      </div>
    </template>
  </SalModal>
</template>

<style scoped>
.game-settings {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-4);
}

.game-settings__language {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.game-settings__label {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-sm);
  font-weight: var(--sal-font-weight-bold);
  color: var(--sal-text-secondary);
  text-align: left;
}

.game-settings__language-list {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.game-settings__sound {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-4);
}

.game-settings__sound-label {
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-sm);
  font-weight: var(--sal-font-weight-bold);
  color: var(--sal-text-primary);
}

.game-settings__actions {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
  width: 100%;
}

.game-settings__support-error {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  color: var(--sal-danger-text);
  text-align: left;
}

.game-settings__experiment {
  display: flex;
  flex-direction: column;
  gap: var(--sal-space-2);
}

.game-settings__hint {
  margin: 0;
  font-size: var(--sal-font-size-sm);
  line-height: 1.45;
  color: var(--sal-text-secondary);
  text-align: left;
}

.game-settings__status {
  margin: 0;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  line-height: 1.45;
  color: var(--sal-text-secondary);
  text-align: left;
}
</style>
