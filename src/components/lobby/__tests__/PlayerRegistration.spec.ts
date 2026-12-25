import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import { SALEM_CHARACTERS } from '@/data/characters'
import { MESSAGES } from '@/locales'
import { useGameStore } from '@/stores/gameStore'
import PlayerRegistration from '@/components/lobby/PlayerRegistration.vue'
import CharacterPickerModal from '@/components/lobby/CharacterPickerModal.vue'

function mountRegistration() {
  return mount(PlayerRegistration)
}

async function registerPlayer(
  wrapper: VueWrapper,
  name: string,
  characterIndex: number
) {
  const character = SALEM_CHARACTERS[characterIndex]
  if (!character) {
    throw new Error(`Missing character at index ${String(characterIndex)}`)
  }

  await wrapper.get('input').setValue(name)
  await wrapper
    .get(`[data-character-option="${character.id}"]`)
    .trigger('click')
  await wrapper.get('form').trigger('submit')
}

describe('PlayerRegistration', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('es')
    setActivePinia(createPinia())
  })

  it('reviews players by name and changes only to an available avatar', async () => {
    const store = useGameStore()
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    const player = store.players[0]
    const other = store.players[1]
    const available = SALEM_CHARACTERS[4]
    if (!player || !other || !available) throw new Error('Expected players and character')
    const first = { ...player }
    const wrapper = mount(PlayerRegistration, { props: { review: true } })

    expect(wrapper.text()).toContain('Revisa los avatares')
    expect(wrapper.text()).not.toContain(SALEM_CHARACTERS[0]?.name ?? '')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[aria-label^="Quitar"]').exists()).toBe(false)
    expect(wrapper.get('.player-registration__player').text()).toBe('Player 1')
    await wrapper.get('[aria-label="Cambiar avatar de Player 1, Avatar 1"]').trigger('click')

    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.text()).toContain(MESSAGES.es.lobby.pickerTitle)
    expect(dialog.text()).toContain(MESSAGES.es.lobby.avatarHint)
    for (const character of SALEM_CHARACTERS) {
      expect(dialog.text()).not.toContain(character.name)
    }
    expect(wrapper.get(`[data-character-option="${first.characterId}"]`).text()).toContain(
      MESSAGES.es.common.avatarLabel(1)
    )
    expect(wrapper.get(`[data-character-option="${first.characterId}"]`).attributes('aria-pressed')).toBe(
      'true'
    )
    expect(wrapper.get(`[data-character-option="${first.characterId}"]`).attributes('disabled')).toBeUndefined()
    expect(wrapper.get(`[data-character-option="${other.characterId}"]`).text()).toContain(
      MESSAGES.es.common.avatarLabel(2)
    )
    expect(wrapper.get(`[data-character-option="${other.characterId}"]`).attributes('disabled')).toBeDefined()
    expect(wrapper.get(`[data-character-option="${other.characterId}"]`).text()).toContain(
      MESSAGES.es.lobby.takenBadge
    )
    await wrapper.get(`[data-character-option="${available.id}"]`).trigger('click')
    expect(store.players[0]).toEqual({ ...first, characterId: available.id })
    await wrapper.get('[data-testid="play-button"]').trigger('click')
    expect(store.phase).toBe('gathering')
  })

  it('presents portrait-only avatars with help, unique labels and no card identities', async () => {
    setLocale('en')
    const wrapper = mountRegistration()
    const picker = wrapper.get('[data-testid="inline-character-picker"]')
    const labels: string[] = []

    expect(picker.text()).toContain('Choose your avatar')
    expect(picker.text()).toContain(
      'Your avatar is just for display. Your card determines your character.'
    )
    for (const [index, character] of SALEM_CHARACTERS.entries()) {
      const option = picker.get(`[data-character-option="${character.id}"]`)
      const label = MESSAGES.en.common.avatarLabel(index + 1)
      expect(option.find(`[data-character-id="${character.id}"]`).exists()).toBe(true)
      expect(option.text()).toBe('')
      expect(option.attributes('aria-label')).toBe(label)
      labels.push(option.attributes('aria-label') ?? '')
      expect(option.attributes('aria-pressed')).toBe('false')
      expect(wrapper.text()).not.toContain(character.name)
    }
    expect(new Set(labels).size).toBe(SALEM_CHARACTERS.length)

    const firstId = SALEM_CHARACTERS[0]?.id ?? ''
    const firstOption = picker.get(`[data-character-option="${firstId}"]`)
    await firstOption.trigger('click')
    expect(firstOption.attributes('aria-pressed')).toBe('true')
    const preview = wrapper.get('.player-registration__preview')
    expect(preview.text()).toBe(MESSAGES.en.common.avatarLabel(1))
    expect(preview.find(`[data-character-id="${firstId}"]`).exists()).toBe(true)
  })

  it('adds players with selected avatars and validates missing fields', async () => {
    const wrapper = mountRegistration()
    const store = useGameStore()

    await wrapper.get('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(store.players).toHaveLength(0)

    await registerPlayer(wrapper, 'Ana', 0)

    expect(store.players).toHaveLength(1)
    expect(store.players[0]?.name).toBe('Ana')
    expect(store.players[0]?.characterId).toBe(SALEM_CHARACTERS[0]?.id)
    expect(wrapper.get('.player-registration__player').text()).toBe('Ana')
    expect(wrapper.text()).not.toContain(SALEM_CHARACTERS[0]?.name ?? '')
  })

  it('shows missingCharacter alert on the avatar grid rather than the name input', async () => {
    const wrapper = mountRegistration()
    const store = useGameStore()

    await wrapper.get('input').setValue('Ana')
    await wrapper.get('form').trigger('submit')

    const picker = wrapper.get('[data-testid="inline-character-picker"]')
    expect(picker.classes()).toContain('is-error')
    expect(picker.get('[role="alert"]').text()).toBe('Elige un avatar.')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(store.players).toHaveLength(0)
  })

  it('enforces unique avatar selection in the inline avatar picker', async () => {
    const wrapper = mountRegistration()

    await registerPlayer(wrapper, 'Ana', 0)

    expect(wrapper.findComponent(CharacterPickerModal).exists()).toBe(false)
    expect(wrapper.find('[data-testid="inline-character-picker"]').exists()).toBe(true)

    const takenId = SALEM_CHARACTERS[0]?.id ?? ''
    const takenButton = wrapper.get(`[data-character-option="${takenId}"]`)
    expect(takenButton.attributes('disabled')).toBeDefined()
    expect(takenButton.text()).toContain('Elegido')

    const availableId = SALEM_CHARACTERS[1]?.id ?? ''
    const availableButton = wrapper.get(`[data-character-option="${availableId}"]`)
    expect(availableButton.attributes('disabled')).toBeUndefined()
  })

  it('enables Play only when 4 to 12 players are registered and starts the game on click', async () => {
    const wrapper = mountRegistration()
    const store = useGameStore()

    const playButton = () => wrapper.get('[data-testid="play-button"]')
    expect(playButton().attributes('disabled')).toBeDefined()

    await registerPlayer(wrapper, 'Ana', 0)
    await registerPlayer(wrapper, 'Luis', 1)
    await registerPlayer(wrapper, 'Marta', 2)
    expect(playButton().attributes('disabled')).toBeDefined()

    await registerPlayer(wrapper, 'Pedro', 3)
    expect(playButton().attributes('disabled')).toBeUndefined()

    await playButton().trigger('click')
    expect(store.phase).toBe('gathering')
  })

  it('allows removing a player and frees their character', async () => {
    const wrapper = mountRegistration()
    const store = useGameStore()

    await registerPlayer(wrapper, 'Ana', 0)
    await registerPlayer(wrapper, 'Luis', 1)
    await registerPlayer(wrapper, 'Marta', 2)
    await registerPlayer(wrapper, 'Pedro', 3)

    expect(store.players).toHaveLength(4)

    await wrapper.get('[aria-label="Quitar a Ana, Avatar 1"]').trigger('click')
    expect(store.players).toHaveLength(3)
    expect(wrapper.get('[data-testid="play-button"]').attributes('disabled')).toBeDefined()

    const freedId = SALEM_CHARACTERS[0]?.id ?? ''
    expect(
      wrapper.get(`[data-character-option="${freedId}"]`).attributes('disabled')
    ).toBeUndefined()
  })

  it('distinguishes duplicate names in lobby actions and registered portraits', () => {
    const store = useGameStore()
    const names = ['Ana', 'Ana', 'Clara', 'Diego']
    names.forEach((name, index) => {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error(`Missing character at index ${String(index)}`)
      expect(store.addPlayer(name, character.id).ok).toBe(true)
    })
    const first = store.players[0]
    const second = store.players[1]
    if (!first || !second) throw new Error('Missing duplicate-name players')

    const wrapper = mountRegistration()
    const portraits = wrapper.findAll('.player-registration__player [data-character-id]')
    expect(portraits[0]?.attributes('aria-label')).toContain(MESSAGES.es.common.avatarLabel(1))
    expect(portraits[0]?.attributes('aria-hidden')).toBeUndefined()
    expect(portraits[1]?.attributes('aria-label')).toContain(MESSAGES.es.common.avatarLabel(2))
    expect(
      wrapper.find(`[aria-label="Quitar a Ana, ${MESSAGES.es.common.avatarLabel(1)}"]`).exists()
    ).toBe(true)
    expect(
      wrapper.find(`[aria-label="Quitar a Ana, ${MESSAGES.es.common.avatarLabel(2)}"]`).exists()
    ).toBe(true)
    wrapper.unmount()

    const reviewWrapper = mount(PlayerRegistration, { props: { review: true } })
    expect(
      reviewWrapper
        .find(`[aria-label="Cambiar avatar de Ana, ${MESSAGES.es.common.avatarLabel(1)}"]`)
        .exists()
    ).toBe(true)
    expect(
      reviewWrapper
        .find(`[aria-label="Cambiar avatar de Ana, ${MESSAGES.es.common.avatarLabel(2)}"]`)
        .exists()
    ).toBe(true)
  })
})
