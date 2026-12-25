<script setup lang="ts">
import { computed } from 'vue'
import villageBackdrop from '@/assets/village-lantern-market.webp'
import VillagerSprite from '@/components/village/VillagerSprite.vue'
import { useLocale } from '@/composables/game/useLocale'
import type { GamePhase, Player } from '@/types/game'

export interface MiniatureVillageProps {
  players: Player[]
  phase: GamePhase
}

type SkyMood = 'twilight' | 'dawn' | 'day' | 'night'

const PHASE_SKY_MAP: Record<GamePhase, SkyMood> = {
  lobby: 'twilight',
  gathering: 'twilight',
  dawn: 'dawn',
  day: 'day',
  'night-witches': 'night',
  'night-constable': 'night',
  'night-confession': 'night',
  reveal: 'day',
  'victory-villagers': 'day',
  'victory-witches': 'night'
}

const COMPACT_THRESHOLD = 6

const props = defineProps<MiniatureVillageProps>()
const { messages } = useLocale()

const skyMood = computed<SkyMood>(() => PHASE_SKY_MAP[props.phase])
const isCompact = computed(() => props.players.length > COMPACT_THRESHOLD)
const spriteSize = computed(() => (isCompact.value ? 'sm' : 'md'))

function spriteDelay(index: number): string {
  return `${String((index % 5) * 0.35)}s`
}
</script>

<template>
  <section
    :class="[
      'miniature-village',
      `miniature-village--${skyMood}`,
      { 'miniature-village--compact': isCompact }
    ]"
    :data-sky="skyMood"
    :aria-label="messages.village.sceneLabel">
    <div class="miniature-village__street">
      <img
        class="miniature-village__backdrop"
        :src="villageBackdrop"
        alt=""
        width="2896"
        height="1456"
        draggable="false">

      <ul
        v-if="players.length > 0"
        class="miniature-village__villagers">
        <li
          v-for="(player, index) in players"
          :key="player.id"
          class="miniature-village__slot">
          <VillagerSprite
            :character-id="player.characterId"
            :player-name="player.name"
            :alive="player.alive"
            :size="spriteSize"
            :animation-delay="spriteDelay(index)" />
        </li>
      </ul>

      <p
        v-else
        class="miniature-village__empty">
        {{ messages.village.emptySquare }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.miniature-village {
  border-radius: var(--sal-radius-pixel);
  border: var(--sal-border-width-step) solid var(--sal-border-hud);
  overflow: hidden;
  background-color: var(--sal-surface-panel);
  box-shadow: var(--sal-shadow-bevel), var(--sal-shadow-pixel-md);
}

.miniature-village__street {
  position: relative;
  min-height: 280px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 160px var(--sal-space-4) var(--sal-space-4);
  overflow: hidden;
  background-color: var(--sal-surface-panel);
}

.miniature-village--compact .miniature-village__street {
  padding-top: calc(var(--sal-space-8) * 3);
}

.miniature-village__backdrop {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center bottom;
  pointer-events: none;
  user-select: none;
  transition: filter 450ms ease;
}

.miniature-village--compact .miniature-village__backdrop {
  object-position: 58% bottom;
}

.miniature-village--twilight .miniature-village__backdrop {
  filter: brightness(0.94) saturate(0.98);
}

.miniature-village--dawn .miniature-village__backdrop {
  filter: brightness(1.06) saturate(1.04) sepia(0.1);
}

.miniature-village--day .miniature-village__backdrop {
  filter: brightness(1.28) saturate(0.92);
}

.miniature-village--night .miniature-village__backdrop {
  filter: brightness(0.82) saturate(0.9) hue-rotate(-6deg);
}

.miniature-village__villagers {
  position: relative;
  z-index: 1;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-end;
  gap: var(--sal-space-3);
}

.miniature-village__slot {
  display: flex;
  justify-content: center;
}

.miniature-village__empty {
  position: relative;
  z-index: 1;
  margin: 0;
  padding: var(--sal-space-4) 0;
  text-align: center;
  color: var(--sal-text-secondary);
  font-size: var(--sal-font-size-sm);
}

@media (prefers-reduced-motion: reduce) {
  .miniature-village__backdrop {
    transition: none;
  }
}
</style>
