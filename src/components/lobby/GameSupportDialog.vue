<script setup lang="ts">
import { ref, watch } from 'vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import { useLocale } from '@/composables/game/useLocale'
import { KOFI_WIDGET_URL } from '@/constants/support'

type WidgetStatus = 'loading' | 'ready' | 'error'

const open = defineModel<boolean>('open', { default: false })
const { messages } = useLocale()
const status = ref<WidgetStatus>('loading')
const frameKey = ref(0)

watch(open, (isOpen) => {
  if (!isOpen) return
  status.value = 'loading'
  frameKey.value += 1
})

function handleLoad(): void {
  status.value = 'ready'
}

function handleError(): void {
  status.value = 'error'
}

function retry(): void {
  status.value = 'loading'
  frameKey.value += 1
}
</script>

<template>
  <SalModal
    v-model:open="open"
    :title="messages.support.title"
    manage-focus>
    <div class="game-support">
      <div class="game-support__frame">
        <iframe
          v-if="status !== 'error'"
          :key="frameKey"
          class="game-support__widget"
          :src="KOFI_WIDGET_URL"
          :title="messages.support.widgetTitle"
          data-testid="kofi-widget"
          @load="handleLoad"
          @error="handleError" />

        <div
          v-if="status === 'loading'"
          class="game-support__status"
          role="status">
          {{ messages.support.loading }}
        </div>

        <div
          v-else-if="status === 'error'"
          class="game-support__error">
          <p
            class="game-support__error-text"
            role="alert">
            {{ messages.support.loadError }}
          </p>

          <SalButton
            variant="secondary"
            size="md"
            data-testid="kofi-retry-button"
            @click="retry">
            {{ messages.support.retry }}
          </SalButton>
        </div>
      </div>
    </div>
  </SalModal>
</template>

<style scoped>
.game-support {
  display: flex;
  justify-content: center;
}

.game-support__frame {
  position: relative;
  width: 325px;
  max-width: 100%;
  height: min(620px, calc(90dvh - 110px));
  overflow: hidden;
  border-radius: var(--sal-radius-lg);
  background-color: var(--sal-surface-parchment);
}

.game-support__widget {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.game-support__status,
.game-support__error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sal-space-3);
  padding: var(--sal-space-4);
  text-align: center;
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-sm);
  color: var(--sal-text-ink-muted);
}

.game-support__status {
  background-color: var(--sal-surface-parchment);
}

.game-support__error-text {
  margin: 0;
  color: var(--sal-text-ink);
}
</style>
