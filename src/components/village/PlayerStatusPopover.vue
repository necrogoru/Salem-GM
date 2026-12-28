<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import SalBadge from '@/components/sal-ui/SalBadge.vue'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalCard from '@/components/sal-ui/SalCard.vue'
import { useLocale } from '@/composables/game/useLocale'
import type { Player } from '@/types/game'

export interface PlayerStatusPopoverProps {
  player: Player
  anchor: HTMLElement
  popoverId: string
}

const VIEWPORT_MARGIN = 8
const ANCHOR_GAP = 12
const ARROW_INSET = 16
const POPOVER_WIDTH = 256
const POPOVER_HEIGHT = 104

const props = defineProps<PlayerStatusPopoverProps>()
const emit = defineEmits<{
  select: [alive: boolean]
  close: []
}>()

const { messages } = useLocale()
const titleId = useId()
const popoverEl = ref<HTMLElement | null>(null)
const isBelow = ref(false)
const left = ref(0)
const top = ref(0)
const arrowLeft = ref(0)

const popoverStyle = computed(() => ({
  left: `${String(left.value)}px`,
  top: `${String(top.value)}px`,
  '--arrow-left': `${String(arrowLeft.value)}px`
}))

function updatePosition(): void {
  const popover = popoverEl.value
  if (!popover) return

  const anchorRect = props.anchor.getBoundingClientRect()
  const popoverRect = popover.getBoundingClientRect()
  const width = popoverRect.width || POPOVER_WIDTH
  const height = popoverRect.height || POPOVER_HEIGHT
  const anchorCenter = anchorRect.left + anchorRect.width / 2
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN)

  left.value = Math.min(Math.max(anchorCenter - width / 2, VIEWPORT_MARGIN), maxLeft)

  const aboveTop = anchorRect.top - height - ANCHOR_GAP
  isBelow.value = aboveTop < VIEWPORT_MARGIN
  top.value = isBelow.value ? anchorRect.bottom + ANCHOR_GAP : aboveTop

  const rawArrowLeft = anchorCenter - left.value
  arrowLeft.value = Math.min(Math.max(rawArrowLeft, ARROW_INSET), width - ARROW_INSET)
}

function actionButtons(): HTMLButtonElement[] {
  return Array.from(
    popoverEl.value?.querySelectorAll<HTMLButtonElement>(
      '[data-testid="player-status-alive"], [data-testid="player-status-eliminated"]'
    ) ?? []
  )
}

function focusFirstAction(): void {
  actionButtons()[0]?.focus()
}

function closeAndRestoreFocus(): void {
  emit('close')
  props.anchor.focus()
}

function handleSelect(alive: boolean): void {
  if (alive !== props.player.alive) emit('select', alive)
  closeAndRestoreFocus()
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeAndRestoreFocus()
    return
  }
  if (event.key !== 'Tab') return

  const popover = popoverEl.value
  const target = event.target
  const active = document.activeElement
  const isInside =
    popover !== null &&
    ((target instanceof Node && popover.contains(target)) ||
      (active instanceof Node && popover.contains(active)))
  if (!isInside) return

  const buttons = actionButtons()
  if (buttons.length === 0) return

  const current = buttons.findIndex((button) => button === active || button === target)
  const next = event.shiftKey
    ? (current === -1 ? buttons.length - 1 : (current - 1 + buttons.length) % buttons.length)
    : (current + 1) % buttons.length
  event.preventDefault()
  buttons[next]?.focus()
}

function handlePointerDown(event: Event): void {
  const target = event.target
  if (!(target instanceof Node)) return
  if (popoverEl.value?.contains(target) || props.anchor.contains(target)) return
  emit('close')
}

onMounted(() => {
  updatePosition()
  focusFirstAction()
  document.addEventListener('keydown', handleKeydown)
  document.addEventListener('pointerdown', handlePointerDown)
  window.addEventListener('resize', updatePosition)
  window.addEventListener('scroll', updatePosition, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('pointerdown', handlePointerDown)
  window.removeEventListener('resize', updatePosition)
  window.removeEventListener('scroll', updatePosition, true)
})

watch(
  () => props.anchor,
  () => {
    updatePosition()
  },
  { flush: 'post' }
)
</script>

<template>
  <Teleport to="body">
    <div
      :id="popoverId"
      ref="popoverEl"
      role="dialog"
      aria-modal="false"
      :aria-labelledby="titleId"
      :class="['player-status-popover', { 'is-below': isBelow }]"
      :style="popoverStyle"
      data-testid="player-status-popover">
      <SalCard
        variant="elevated"
        padding="sm">
        <template #header>
          <div class="player-status-popover__header">
            <p
              :id="titleId"
              class="player-status-popover__title"
              data-testid="player-status-title">
              {{ messages.village.statusTitle(player.name) }}
            </p>

            <SalBadge
              :tone="player.alive ? 'success' : 'danger'"
              size="sm"
              data-testid="player-status-badge">
              {{
                player.alive ? messages.village.statusAlive : messages.village.statusEliminated
              }}
            </SalBadge>
          </div>
        </template>

        <div class="player-status-popover__actions">
          <SalButton
            variant="secondary"
            size="md"
            block
            data-testid="player-status-alive"
            @click="handleSelect(true)">
            {{ messages.village.statusAlive }}
          </SalButton>

          <SalButton
            variant="danger"
            size="md"
            block
            data-testid="player-status-eliminated"
            @click="handleSelect(false)">
            {{ messages.village.statusEliminated }}
          </SalButton>
        </div>
      </SalCard>

      <span
        class="player-status-popover__arrow"
        aria-hidden="true" />
    </div>
  </Teleport>
</template>

<style scoped>
.player-status-popover {
  position: fixed;
  z-index: var(--sal-z-hud);
  width: calc(var(--sal-space-8) * 8);
  max-width: calc(100vw - var(--sal-space-4));
}

.player-status-popover__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sal-space-2);
}

.player-status-popover__title {
  margin: 0;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--sal-text-secondary);
  font-family: var(--sal-font-mono);
  font-size: var(--sal-font-size-xs);
  font-weight: var(--sal-font-weight-bold);
  letter-spacing: var(--sal-tracking-hud);
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.player-status-popover__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sal-space-2);
}

.player-status-popover__arrow {
  position: absolute;
  left: var(--arrow-left, 50%);
  bottom: calc(var(--sal-space-1) * -1 - 1px);
  z-index: 2;
  width: var(--sal-space-2);
  height: var(--sal-space-2);
  margin-left: calc(var(--sal-space-2) / -2);
  background-color: var(--sal-surface-elevated);
  border-right: var(--sal-border-width-step) solid var(--sal-border-strong);
  border-bottom: var(--sal-border-width-step) solid var(--sal-border-strong);
  transform: rotate(45deg);
}

.player-status-popover.is-below .player-status-popover__arrow {
  top: calc(var(--sal-space-1) * -1 - 1px);
  bottom: auto;
  transform: rotate(225deg);
}
</style>
