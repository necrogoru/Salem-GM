import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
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

function queryPopover(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="player-status-popover"]')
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

describe('MiniatureVillage player status actions', () => {
  let wrapper: VueWrapper | null = null

  beforeEach(() => {
    setLocale('es')
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    document.body.innerHTML = ''
  })

  function mountVillage(players: Player[], phase: GamePhase): VueWrapper {
    wrapper = mount(MiniatureVillage, {
      attachTo: document.body,
      props: { players, phase }
    })
    return wrapper
  }

  it('renders no status triggers or popover in the lobby', () => {
    const village = mountVillage(createAllPlayers().slice(0, 4), 'lobby')

    expect(village.findAll('[data-testid^="player-status-trigger-"]')).toHaveLength(0)
    expect(queryPopover()).toBeNull()
    expect(village.findAllComponents(VillagerSprite)).toHaveLength(4)
  })

  it('renders a labelled icon-only trigger above each sprite in every non-lobby phase', () => {
    const phases: GamePhase[] = [
      'gathering',
      'dawn',
      'day',
      'night-witches',
      'night-constable',
      'night-confession',
      'reveal',
      'victory-villagers',
      'victory-witches'
    ]

    for (const phase of phases) {
      const village = mountVillage(createAllPlayers().slice(0, 4), phase)
      const triggers = village.findAll('[data-testid^="player-status-trigger-"]')

      expect(triggers).toHaveLength(4)
      const first = village.get('[data-testid="player-status-trigger-player-1"]')
      expect(first.attributes('aria-label')).toBe('Cambiar estado de Jugador 1')
      expect(first.attributes('title')).toBe('Cambiar estado de Jugador 1')
      expect(first.attributes('aria-haspopup')).toBe('dialog')
      expect(first.attributes('aria-expanded')).toBe('false')
      expect(first.attributes('aria-controls')).toBeUndefined()
      expect(first.classes()).toContain('sal-button--icon-only')
      expect(first.classes()).toContain('sal-button--md')
      expect(first.classes()).toContain('sal-button--secondary')

      const slot = village.get('li.miniature-village__slot')
      expect(slot.find('[data-testid="player-status-trigger-player-1"]').exists()).toBe(true)
      expect(slot.findComponent(VillagerSprite).exists()).toBe(true)

      wrapper?.unmount()
      wrapper = null
    }
  })

  it('opens an anchored popover from a trigger and toggles it closed', async () => {
    const village = mountVillage(createAllPlayers().slice(0, 4), 'day')
    const trigger = village.get('[data-testid="player-status-trigger-player-1"]')

    await trigger.trigger('click')

    const popover = queryPopover()
    expect(popover).not.toBeNull()
    expect(popover?.getAttribute('role')).toBe('dialog')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(trigger.attributes('aria-controls')).toBe(popover?.id)
    expect(trigger.classes()).toContain('sal-button--primary')
    expect(trigger.classes()).not.toContain('sal-button--secondary')
    expect(
      document.querySelector('[data-testid="player-status-title"]')?.textContent.trim()
    ).toBe('Estado de Jugador 1')
    expect(
      document.querySelector('[data-testid="player-status-badge"]')?.textContent.trim()
    ).toBe('Viva')
    expect(document.activeElement?.getAttribute('data-testid')).toBe('player-status-alive')

    const otherTrigger = village.get('[data-testid="player-status-trigger-player-2"]')
    expect(otherTrigger.attributes('aria-expanded')).toBe('false')
    expect(otherTrigger.attributes('aria-controls')).toBeUndefined()
    expect(otherTrigger.classes()).toContain('sal-button--secondary')

    await trigger.trigger('click')

    expect(queryPopover()).toBeNull()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(trigger.attributes('aria-controls')).toBeUndefined()
    expect(trigger.classes()).toContain('sal-button--secondary')
    expect(trigger.classes()).not.toContain('sal-button--primary')
  })

  it('relays eliminating and reviving selections and closes after selecting', async () => {
    const players = createAllPlayers().slice(0, 4)
    const village = mountVillage(players, 'day')

    await village.get('[data-testid="player-status-trigger-player-1"]').trigger('click')
    document.querySelector<HTMLButtonElement>('[data-testid="player-status-eliminated"]')?.click()
    await nextTick()

    expect(village.emitted('set-player-alive')).toEqual([['player-1', false]])
    expect(queryPopover()).toBeNull()
    expect(
      village.get('[data-testid="player-status-trigger-player-1"]').attributes('aria-expanded')
    ).toBe('false')

    const withDeadPlayer = createAllPlayers().slice(0, 4)
    const deadPlayer = withDeadPlayer[1]
    if (!deadPlayer) throw new Error('Missing second player')
    deadPlayer.alive = false
    await village.setProps({ players: withDeadPlayer })
    await village.get('[data-testid="player-status-trigger-player-2"]').trigger('click')
    expect(
      document.querySelector('[data-testid="player-status-badge"]')?.textContent.trim()
    ).toBe('Eliminada')
    document.querySelector<HTMLButtonElement>('[data-testid="player-status-alive"]')?.click()
    await nextTick()

    expect(village.emitted('set-player-alive')).toEqual([
      ['player-1', false],
      ['player-2', true]
    ])
    expect(queryPopover()).toBeNull()

    await village.get('[data-testid="player-status-trigger-player-3"]').trigger('click')
    document.querySelector<HTMLButtonElement>('[data-testid="player-status-alive"]')?.click()
    await nextTick()

    expect(village.emitted('set-player-alive')).toHaveLength(2)
    expect(queryPopover()).toBeNull()
  })

  it('keeps only one popover open and moves the active trigger state', async () => {
    const village = mountVillage(createAllPlayers().slice(0, 4), 'day')
    const firstTrigger = village.get('[data-testid="player-status-trigger-player-1"]')
    const secondTrigger = village.get('[data-testid="player-status-trigger-player-2"]')

    await firstTrigger.trigger('click')
    await secondTrigger.trigger('click')

    expect(document.querySelectorAll('[data-testid="player-status-popover"]')).toHaveLength(1)
    expect(
      document.querySelector('[data-testid="player-status-title"]')?.textContent.trim()
    ).toBe('Estado de Jugador 2')
    expect(firstTrigger.attributes('aria-expanded')).toBe('false')
    expect(firstTrigger.attributes('aria-controls')).toBeUndefined()
    expect(firstTrigger.classes()).toContain('sal-button--secondary')
    expect(secondTrigger.attributes('aria-expanded')).toBe('true')
    expect(secondTrigger.attributes('aria-controls')).toBe(queryPopover()?.id)
    expect(secondTrigger.classes()).toContain('sal-button--primary')
  })

  it('closes the popover when the phase returns to lobby or the active player is removed', async () => {
    const players = createAllPlayers().slice(0, 4)
    const village = mountVillage(players, 'day')

    await village.get('[data-testid="player-status-trigger-player-1"]').trigger('click')
    expect(queryPopover()).not.toBeNull()

    await village.setProps({ phase: 'lobby' })
    expect(queryPopover()).toBeNull()
    expect(village.findAll('[data-testid^="player-status-trigger-"]')).toHaveLength(0)

    await village.setProps({ phase: 'day' })
    await village.get('[data-testid="player-status-trigger-player-1"]').trigger('click')
    expect(queryPopover()).not.toBeNull()

    await village.setProps({ players: players.slice(1) })
    expect(queryPopover()).toBeNull()
    expect(village.find('[data-testid="player-status-trigger-player-1"]').exists()).toBe(false)
    expect(
      village.get('[data-testid="player-status-trigger-player-2"]').attributes('aria-expanded')
    ).toBe('false')
  })
})
