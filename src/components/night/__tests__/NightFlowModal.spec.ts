import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { setLocale } from '@/composables/game/useLocale'
import { SALEM_CHARACTERS } from '@/data/characters'
import { MESSAGES } from '@/locales'
import { useGameStore } from '@/stores/gameStore'
import NightFlowModal from '@/components/night/NightFlowModal.vue'
import RevealModal from '@/components/night/RevealModal.vue'

const audioMocks = vi.hoisted(() => ({
  playCue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  stopNarration: vi.fn<() => void>(),
  playAmbient: vi.fn<() => void>()
}))

vi.mock('@/services/audioService', () => ({
  playCue: audioMocks.playCue,
  stopNarration: audioMocks.stopNarration,
  playAmbient: audioMocks.playAmbient
}))

function setupDayGame() {
  const store = useGameStore()
  const names = ['Ana', 'Beto', 'Clara', 'Diego']
  names.forEach((name, index) => {
    const character = SALEM_CHARACTERS[index]
    if (!character) throw new Error(`Missing character at index ${String(index)}`)
    expect(store.addPlayer(name, character.id).ok).toBe(true)
  })
  expect(store.startGame().ok).toBe(true)
  expect(store.startDawn().ok).toBe(true)
  expect(store.completeDawn().ok).toBe(true)
  return store
}

function expectNoCharacterNames(text: string): void {
  for (const character of SALEM_CHARACTERS) {
    expect(text).not.toContain(character.name)
  }
}

describe('NightFlowModal and RevealModal', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('es')
    setActivePinia(createPinia())
    vi.clearAllMocks()
    audioMocks.playCue.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not render dialogs or play cues during day phase', () => {
    setupDayGame()
    const nightWrapper = mount(NightFlowModal)
    const revealWrapper = mount(RevealModal)

    expect(nightWrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(revealWrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(audioMocks.playCue).not.toHaveBeenCalled()
  })

  it('requires selecting a witch target before advancing and steps through night to day', async () => {
    vi.useFakeTimers()
    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)
    const revealWrapper = mount(RevealModal)

    expect(store.startNight().ok).toBe(true)
    await nextTick()

    expect(nightWrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(audioMocks.playCue).toHaveBeenCalledWith('night-witches')
    expect(nightWrapper.text()).not.toContain('Pregonero')
    expectNoCharacterNames(nightWrapper.text())

    const targetButtons = nightWrapper.findAll('[data-testid^="night-target-option-"]')
    expect(targetButtons).toHaveLength(store.players.length)
    for (const button of targetButtons) {
      expect(button.attributes('aria-pressed')).toBe('false')
    }

    await nightWrapper.get('[data-testid="night-witches-next"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('night-witches')
    expect(nightWrapper.find('[role="alert"]').exists()).toBe(true)
    expect(nightWrapper.get('[role="alert"]').text()).toContain('víctima')

    const chosenTarget = store.players[1]
    if (!chosenTarget) throw new Error('Missing second player')
    await nightWrapper.get(`[data-testid="night-target-option-${chosenTarget.id}"]`).trigger('click')
    await nextTick()

    expect(store.nightTargetId).toBe(chosenTarget.id)
    expect(nightWrapper.find('[role="alert"]').exists()).toBe(false)
    expect(
      nightWrapper
        .get(`[data-testid="night-target-option-${chosenTarget.id}"]`)
        .attributes('aria-pressed')
    ).toBe('true')

    await nightWrapper.get('[data-testid="night-witches-next"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('night-constable')
    expect(audioMocks.playCue).toHaveBeenCalledWith('night-constable')
    expect(nightWrapper.find('[data-testid^="night-protect-option-"]').exists()).toBe(false)
    expect(nightWrapper.find('[data-testid="night-constable-next"]').exists()).toBe(false)
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain('12 s')

    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain('11 s')

    vi.advanceTimersByTime(11_000)
    await nextTick()

    expect(store.phase).toBe('night-confession')
    expect(audioMocks.playCue).toHaveBeenCalledWith('night-confession')
    expect(nightWrapper.text()).toContain('confesar')

    await nightWrapper.get('[data-testid="night-reveal-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('reveal')
    expect(nightWrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(revealWrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(audioMocks.playCue).toHaveBeenCalledWith('reveal-night')
    expect(revealWrapper.text()).not.toContain('Pregonero')
    expectNoCharacterNames(revealWrapper.text())

    const targetCard = revealWrapper.get('[data-testid="reveal-target-card"]')
    expect(targetCard.text()).toContain(chosenTarget.name)
    expect(targetCard.find(`[data-character-id="${chosenTarget.characterId}"]`).exists()).toBe(true)

    expect(revealWrapper.text()).toContain('martillo')
    expect(revealWrapper.text()).toContain('tres últimas palabras')
    expect(revealWrapper.text()).toContain('Barajen el descarte')

    expect(revealWrapper.text()).toContain('Destino de la víctima')
    expect(revealWrapper.get('[data-testid="reveal-fate-badge"]').text()).toContain('Sin marcar')
    expect(
      revealWrapper.get('[data-testid="reveal-fate-saved"]').attributes('aria-pressed')
    ).toBe('false')
    expect(revealWrapper.get('[data-testid="reveal-fate-died"]').attributes('aria-pressed')).toBe(
      'false'
    )

    await revealWrapper.get('[data-testid="reveal-continue-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('reveal')
    expect(
      revealWrapper.get('[data-testid="reveal-continue-button"]').attributes('disabled')
    ).toBeUndefined()
    const fateError = revealWrapper.get('[data-testid="reveal-fate-error"]')
    expect(fateError.attributes('role')).toBe('alert')
    expect(fateError.text()).toBe('Marca si la víctima se salva o muere antes de continuar.')

    await revealWrapper.get('[data-testid="reveal-fate-saved"]').trigger('click')
    await nextTick()

    expect(store.nightTargetFate).toBe('saved')
    expect(chosenTarget.alive).toBe(true)
    expect(revealWrapper.get('[data-testid="reveal-fate-badge"]').text()).toContain('Viva')
    expect(
      revealWrapper.get('[data-testid="reveal-fate-saved"]').attributes('aria-pressed')
    ).toBe('true')
    expect(revealWrapper.find('[data-testid="reveal-fate-error"]').exists()).toBe(false)
    const savedSprite = targetCard.get(`[data-character-id="${chosenTarget.characterId}"]`)
    expect(savedSprite.attributes('data-alive')).toBe('true')
    expect(savedSprite.attributes('aria-label')).toContain('vivo')

    await revealWrapper.get('[data-testid="reveal-fate-died"]').trigger('click')
    await nextTick()

    expect(store.nightTargetFate).toBe('died')
    expect(chosenTarget.alive).toBe(false)
    expect(revealWrapper.get('[data-testid="reveal-fate-badge"]').text()).toContain('Eliminada')
    expect(revealWrapper.get('[data-testid="reveal-fate-died"]').attributes('aria-pressed')).toBe(
      'true'
    )
    expect(
      revealWrapper.get('[data-testid="reveal-fate-saved"]').attributes('aria-pressed')
    ).toBe('false')
    const deadSprite = targetCard.get(`[data-character-id="${chosenTarget.characterId}"]`)
    expect(deadSprite.attributes('data-alive')).toBe('false')
    expect(deadSprite.attributes('aria-label')).toContain('eliminado')

    await revealWrapper.get('[data-testid="reveal-continue-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('day')
    expect(store.nightTargetId).toBeNull()
    expect(store.nightTargetFate).toBeNull()
    expect(revealWrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('day')
  })

  it('distinguishes duplicate player names with localized avatars on night targets', async () => {
    const store = useGameStore()
    const names = ['Ana', 'Ana', 'Clara', 'Diego']
    names.forEach((name, index) => {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error(`Missing character at index ${String(index)}`)
      expect(store.addPlayer(name, character.id).ok).toBe(true)
    })
    expect(store.startGame().ok).toBe(true)
    expect(store.startDawn().ok).toBe(true)
    expect(store.completeDawn().ok).toBe(true)
    const nightWrapper = mount(NightFlowModal)
    expect(store.startNight().ok).toBe(true)
    await nextTick()

    const first = store.players[0]
    const second = store.players[1]
    if (!first || !second) throw new Error('Missing duplicate-name players')
    const firstTarget = nightWrapper.get(`[data-testid="night-target-option-${first.id}"]`)
    const secondTarget = nightWrapper.get(`[data-testid="night-target-option-${second.id}"]`)

    expect(firstTarget.text()).toContain('Ana')
    expect(firstTarget.text()).toContain(MESSAGES.es.common.avatarLabel(1))
    expect(secondTarget.text()).toContain('Ana')
    expect(secondTarget.text()).toContain(MESSAGES.es.common.avatarLabel(2))
    expect(firstTarget.text()).not.toBe(secondTarget.text())
  })

  it('keeps the same localized avatar on reveal for duplicate player names', async () => {
    const store = useGameStore()
    const names = ['Ana', 'Ana', 'Clara', 'Diego']
    names.forEach((name, index) => {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error(`Missing character at index ${String(index)}`)
      expect(store.addPlayer(name, character.id).ok).toBe(true)
    })
    expect(store.startGame().ok).toBe(true)
    expect(store.startDawn().ok).toBe(true)
    expect(store.completeDawn().ok).toBe(true)
    const revealWrapper = mount(RevealModal)
    expect(store.startNight().ok).toBe(true)

    const second = store.players[1]
    if (!second) throw new Error('Missing second player')
    expect(store.selectNightTarget(second.id).ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    await nextTick()

    const targetCard = revealWrapper.get('[data-testid="reveal-target-card"]')
    expect(targetCard.text()).toContain('Ana')
    expect(targetCard.text()).toContain(MESSAGES.es.common.avatarLabel(2))
    expect(targetCard.text()).not.toContain(MESSAGES.es.common.avatarLabel(1))
    expectNoCharacterNames(targetCard.text())
    const portrait = targetCard.get(`[data-character-id="${second.characterId}"]`)
    expect(portrait.attributes('aria-label')).toContain(MESSAGES.es.common.avatarLabel(2))
  })

  it('excludes eliminated players from the witch target grid and rejects selecting them', async () => {
    const store = setupDayGame()
    const eliminated = store.players[1]
    if (!eliminated) throw new Error('Missing second player')
    eliminated.alive = false

    const nightWrapper = mount(NightFlowModal)
    expect(store.startNight().ok).toBe(true)
    await nextTick()

    const targetButtons = nightWrapper.findAll('[data-testid^="night-target-option-"]')
    expect(targetButtons).toHaveLength(store.alivePlayers.length)
    expect(
      nightWrapper.find(`[data-testid="night-target-option-${eliminated.id}"]`).exists()
    ).toBe(false)

    const result = store.selectNightTarget(eliminated.id)
    expect(result.ok).toBe(false)
    expect(result.error).toBe('cannotTargetEliminated')
    expect(store.nightTargetId).toBeNull()
  })

  it('shows a safe fallback in RevealModal when nightTargetPlayer is null', async () => {
    const store = setupDayGame()
    store.phase = 'reveal'
    const revealWrapper = mount(RevealModal)
    await nextTick()

    const targetCard = revealWrapper.get('[data-testid="reveal-target-card"]')
    expect(targetCard.text()).toContain('No se seleccionó víctima esta noche')
    expect(targetCard.find('[data-character-id]').exists()).toBe(false)
    expect(revealWrapper.find('[data-testid="reveal-fate-badge"]').exists()).toBe(false)
    expect(revealWrapper.find('[data-testid="reveal-fate-saved"]').exists()).toBe(false)
    expect(revealWrapper.find('[data-testid="reveal-fate-died"]').exists()).toBe(false)

    await revealWrapper.get('[data-testid="reveal-continue-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('day')
    expect(revealWrapper.find('[data-testid="reveal-fate-error"]').exists()).toBe(false)
  })

  it('shows Game Master hablando while narrating', async () => {
    let resolveCue!: () => void
    audioMocks.playCue.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveCue = resolve
        })
    )

    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)
    const revealWrapper = mount(RevealModal)

    expect(store.startNight().ok).toBe(true)
    await nextTick()

    expect(nightWrapper.text()).toContain('Game Master hablando…')
    expect(nightWrapper.text()).not.toContain('Pregonero')

    resolveCue()
    await nextTick()

    store.phase = 'reveal'
    await nextTick()

    expect(revealWrapper.text()).toContain('Game Master hablando…')
    expect(revealWrapper.text()).not.toContain('Pregonero')

    resolveCue()
    await nextTick()
  })

  it('replays the active audio cue in NightFlowModal and RevealModal', async () => {
    vi.useFakeTimers()
    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)
    const revealWrapper = mount(RevealModal)

    expect(store.startNight().ok).toBe(true)
    await nextTick()

    const nightReplay = nightWrapper
      .findAll('button')
      .find((button) => button.text().includes('Repetir audio'))
    if (!nightReplay) throw new Error('Missing NightFlowModal replay button')
    await nightReplay.trigger('click')
    expect(audioMocks.playCue).toHaveBeenCalledTimes(2)
    expect(audioMocks.playCue).toHaveBeenLastCalledWith('night-witches')

    const chosenTarget = store.players[0]
    if (!chosenTarget) throw new Error('Missing first player')
    await nightWrapper.get(`[data-testid="night-target-option-${chosenTarget.id}"]`).trigger('click')

    await nightWrapper.get('[data-testid="night-witches-next"]').trigger('click')
    await nextTick()
    vi.advanceTimersByTime(12_000)
    await nextTick()
    await nightWrapper.get('[data-testid="night-reveal-button"]').trigger('click')
    await nextTick()

    const revealReplay = revealWrapper
      .findAll('button')
      .find((button) => button.text().includes('Repetir audio'))
    if (!revealReplay) throw new Error('Missing RevealModal replay button')
    await revealReplay.trigger('click')
    expect(audioMocks.playCue).toHaveBeenLastCalledWith('reveal-night')
  })

  it('clears the constable timer on unmount and when leaving night-constable early', async () => {
    vi.useFakeTimers()
    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)

    expect(store.startNight().ok).toBe(true)
    const chosenTarget = store.players[0]
    if (!chosenTarget) throw new Error('Missing first player')
    expect(store.selectNightTarget(chosenTarget.id).ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    await nextTick()
    expect(store.phase).toBe('night-constable')

    const advanceSpy = vi.spyOn(store, 'advanceNightStep')

    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain('7 s')

    store.phase = 'day'
    await nextTick()
    vi.advanceTimersByTime(12_000)
    await nextTick()
    expect(advanceSpy).not.toHaveBeenCalled()
    expect(store.phase).toBe('day')

    store.phase = 'night-constable'
    await nextTick()
    vi.advanceTimersByTime(4000)
    await nextTick()
    nightWrapper.unmount()

    vi.advanceTimersByTime(12_000)
    await nextTick()
    expect(advanceSpy).not.toHaveBeenCalled()
    expect(store.phase).toBe('night-constable')
  })

  it('waits for playCue(night-constable) to finish before starting the 12-second timer', async () => {
    vi.useFakeTimers()
    let resolveConstableCue!: () => void
    audioMocks.playCue.mockImplementation((cueId?: string) => {
      if (cueId === 'night-constable') {
        return new Promise<void>((resolve) => {
          resolveConstableCue = resolve
        })
      }
      return Promise.resolve()
    })

    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)

    expect(store.startNight().ok).toBe(true)
    const chosenTarget = store.players[0]
    if (!chosenTarget) throw new Error('Missing first player')
    expect(store.selectNightTarget(chosenTarget.id).ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    await nextTick()

    expect(store.phase).toBe('night-constable')
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain(
      'Narración en curso (12 s)'
    )

    vi.advanceTimersByTime(15_000)
    await nextTick()
    expect(store.phase).toBe('night-constable')
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain(
      'Narración en curso (12 s)'
    )

    resolveConstableCue()
    await Promise.resolve()
    await nextTick()

    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain(
      'Avance en 12 s'
    )

    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain('11 s')

    vi.advanceTimersByTime(11_000)
    await nextTick()
    expect(store.phase).toBe('night-confession')
  })

  it('does not start the constable timer if unmounted before narration ends', async () => {
    vi.useFakeTimers()
    let resolveConstableCue!: () => void
    audioMocks.playCue.mockImplementation((cueId?: string) => {
      if (cueId === 'night-constable') {
        return new Promise<void>((resolve) => {
          resolveConstableCue = resolve
        })
      }
      return Promise.resolve()
    })

    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)

    expect(store.startNight().ok).toBe(true)
    const chosenTarget = store.players[0]
    if (!chosenTarget) throw new Error('Missing first player')
    expect(store.selectNightTarget(chosenTarget.id).ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    await nextTick()

    expect(store.phase).toBe('night-constable')
    const advanceSpy = vi.spyOn(store, 'advanceNightStep')

    nightWrapper.unmount()
    resolveConstableCue()
    await Promise.resolve()
    await nextTick()

    vi.advanceTimersByTime(12_000)
    await nextTick()
    expect(advanceSpy).not.toHaveBeenCalled()
    expect(store.phase).toBe('night-constable')
  })

  it('ignores stale constable replay completions so replaced narration does not start the timer early', async () => {
    vi.useFakeTimers()
    const resolvers: Array<() => void> = []
    audioMocks.playCue.mockImplementation((cueId?: string) => {
      if (cueId === 'night-constable') {
        return new Promise<void>((resolve) => {
          resolvers.push(resolve)
        })
      }
      return Promise.resolve()
    })

    const store = setupDayGame()
    const nightWrapper = mount(NightFlowModal)

    expect(store.startNight().ok).toBe(true)
    const chosenTarget = store.players[0]
    if (!chosenTarget) throw new Error('Missing first player')
    expect(store.selectNightTarget(chosenTarget.id).ok).toBe(true)
    expect(store.advanceNightStep().ok).toBe(true)
    await nextTick()

    expect(store.phase).toBe('night-constable')
    expect(resolvers).toHaveLength(1)

    // Trigger replay while the initial constable narration is still playing
    const replayButton = nightWrapper
      .findAll('button')
      .find((button) => button.text().includes('Repetir audio'))
    if (!replayButton) throw new Error('Missing replay button')
    await replayButton.trigger('click')
    await nextTick()
    expect(resolvers).toHaveLength(2)

    // Stale completion of the first narration must not clear narrating state or start the timer
    resolvers[0]?.()
    await Promise.resolve()
    await nextTick()

    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain(
      'Narración en curso (12 s)'
    )
    vi.advanceTimersByTime(15_000)
    await nextTick()
    expect(store.phase).toBe('night-constable')

    // Active replay completion starts the 12-second countdown
    resolvers[1]?.()
    await Promise.resolve()
    await nextTick()

    expect(nightWrapper.get('[data-testid="night-constable-timer"]').text()).toContain(
      'Avance en 12 s'
    )
    vi.advanceTimersByTime(12_000)
    await nextTick()
    expect(store.phase).toBe('night-confession')
  })
})
