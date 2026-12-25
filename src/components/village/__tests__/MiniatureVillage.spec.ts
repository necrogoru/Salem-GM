import { beforeEach, describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import { SALEM_CHARACTERS } from '@/data/characters'
import { MESSAGES } from '@/locales'
import type { GamePhase, Player } from '@/types/game'
import VillagerSprite from '@/components/village/VillagerSprite.vue'
import MiniatureVillage from '@/components/village/MiniatureVillage.vue'

function createAllPlayers(): Player[] {
  return SALEM_CHARACTERS.map((character, index) => ({
    id: `player-${String(index + 1)}`,
    name: `Jugador ${String(index + 1)}`,
    characterId: character.id,
    alive: true
  }))
}

describe('VillagerSprite', () => {
  beforeEach(() => {
    setLocale('es')
  })
  it('renders bespoke SVG sprites for all 12 Salem 1692 characters', () => {
    const svgSignatures = new Set<string>()

    for (const [index, character] of SALEM_CHARACTERS.entries()) {
      const wrapper = mount(VillagerSprite, {
        props: {
          characterId: character.id,
          playerName: 'Jugador',
          alive: true,
          hasBlackCat: false
        }
      })

      expect(wrapper.attributes('data-character-id')).toBe(character.id)
      expect(wrapper.attributes('aria-label')).toBe(
        `Jugador, ${MESSAGES.es.common.avatarLabel(index + 1)} (vivo)`
      )
      expect(wrapper.attributes('aria-label')).not.toContain(character.name)
      const svg = wrapper.find('svg.villager-sprite__svg')
      expect(svg.exists()).toBe(true)
      svgSignatures.add(svg.html())
    }

    expect(svgSignatures.size).toBe(12)
  })

  it('reflects alive and dead ghost states without exposing secret roles', () => {
    const aliveWrapper = mount(VillagerSprite, {
      props: {
        characterId: 'john-proctor',
        playerName: 'Ana',
        alive: true,
        hasBlackCat: false
      }
    })

    expect(aliveWrapper.classes()).toContain('is-alive')
    expect(aliveWrapper.classes()).not.toContain('is-dead')
    expect(aliveWrapper.attributes('data-alive')).toBe('true')
    expect(aliveWrapper.attributes('aria-label')).toBe('Ana, Avatar 5 (vivo)')

    const deadWrapper = mount(VillagerSprite, {
      props: {
        characterId: 'john-proctor',
        playerName: 'Ana',
        alive: false,
        hasBlackCat: false
      }
    })

    expect(deadWrapper.classes()).toContain('is-dead')
    expect(deadWrapper.attributes('data-alive')).toBe('false')
    expect(deadWrapper.text()).toContain('Eliminado')
    expect(deadWrapper.attributes('aria-label')).toBe('Ana, Avatar 5 (eliminado)')
    expect(deadWrapper.html()).not.toContain('John Proctor')
    expect(deadWrapper.text()).not.toMatch(/bruja|witch|alguacil|constable/i)
  })

  it('displays the public Black Cat badge only when hasBlackCat is true', () => {
    const withoutCat = mount(VillagerSprite, {
      props: {
        characterId: 'tituba',
        playerName: 'Luis',
        alive: true,
        hasBlackCat: false
      }
    })
    expect(withoutCat.text()).not.toContain('Gato Negro')
    expect(withoutCat.attributes('aria-label')).toBe('Luis, Avatar 11 (vivo)')

    const withCat = mount(VillagerSprite, {
      props: {
        characterId: 'tituba',
        playerName: 'Luis',
        alive: true,
        hasBlackCat: true
      }
    })
    expect(withCat.classes()).toContain('has-black-cat')
    expect(withCat.text()).toContain('Gato Negro')
    expect(withCat.attributes('aria-label')).toBe('Luis, Avatar 11 (vivo, portador del Gato Negro)')
  })
})

describe('MiniatureVillage', () => {
  beforeEach(() => {
    setLocale('es')
  })
  it('renders the Lantern Market Lane backdrop and all 12 positioned villagers', () => {
    const players = createAllPlayers()

    const wrapper = mount(MiniatureVillage, {
      props: {
        players,
        phase: 'day'
      }
    })

    const backdrop = wrapper.get('img.miniature-village__backdrop')
    expect(backdrop.attributes('src')).toContain('village-lantern-market')
    expect(backdrop.attributes('alt')).toBe('')
    expect(wrapper.classes()).toContain('miniature-village--compact')

    const sprites = wrapper.findAllComponents(VillagerSprite)
    expect(sprites).toHaveLength(12)
    expect(sprites.every((sprite) => sprite.classes().includes('is-alive'))).toBe(true)
    expect(sprites[0]?.attributes('aria-label')).toBe('Jugador 1, Avatar 1 (vivo)')
    for (const character of SALEM_CHARACTERS) {
      expect(wrapper.html()).not.toContain(character.name)
    }
    expect(wrapper.html()).not.toMatch(/bruja|witch|alguacil|constable|gato negro|eliminado/i)
  })

  it('places villagers and the village backdrop in the same street scene', () => {
    const wrapper = mount(MiniatureVillage, {
      props: { players: createAllPlayers().slice(0, 6), phase: 'night-witches' }
    })

    const street = wrapper.get('.miniature-village__street')
    expect(street.find('img.miniature-village__backdrop').exists()).toBe(true)
    expect(street.findAllComponents(VillagerSprite)).toHaveLength(6)
    expect(wrapper.classes()).not.toContain('miniature-village--compact')
  })

  it('renders eliminated villagers as dead ghosts while the rest stay alive', () => {
    const players = createAllPlayers()
    const eliminated = players[2]
    if (!eliminated) throw new Error('Missing third player')
    eliminated.alive = false

    const wrapper = mount(MiniatureVillage, {
      props: {
        players,
        phase: 'day'
      }
    })

    const sprites = wrapper.findAllComponents(VillagerSprite)
    expect(sprites).toHaveLength(12)

    const deadSprite = sprites[2]
    if (!deadSprite) throw new Error('Missing third sprite')
    expect(deadSprite.attributes('data-alive')).toBe('false')
    expect(deadSprite.text()).toContain('Eliminado')

    const aliveSprites = sprites.filter((sprite) => sprite.attributes('data-alive') === 'true')
    expect(aliveSprites).toHaveLength(11)
    expect(aliveSprites.every((sprite) => !sprite.text().includes('Eliminado'))).toBe(true)
  })

  it('transitions sky mood across lobby, dawn, day, and night phases', () => {
    const players = createAllPlayers().slice(0, 4)
    const cases: Array<{ phase: GamePhase; expectedSky: string }> = [
      { phase: 'lobby', expectedSky: 'twilight' },
      { phase: 'gathering', expectedSky: 'twilight' },
      { phase: 'dawn', expectedSky: 'dawn' },
      { phase: 'day', expectedSky: 'day' },
      { phase: 'night-witches', expectedSky: 'night' },
      { phase: 'night-constable', expectedSky: 'night' },
      { phase: 'night-confession', expectedSky: 'night' },
      { phase: 'reveal', expectedSky: 'day' },
      { phase: 'victory-villagers', expectedSky: 'day' },
      { phase: 'victory-witches', expectedSky: 'night' }
    ]

    for (const { phase, expectedSky } of cases) {
      const wrapper = mount(MiniatureVillage, {
        props: {
          players,
          phase
        }
      })

      expect(wrapper.attributes('data-sky')).toBe(expectedSky)
    }
  })
})
