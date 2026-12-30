import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import App from '@/App.vue'
import { initLocale, setLocale } from '@/composables/game/useLocale'
import { WITCH_LAUGH_COOLDOWN_MS } from '@/composables/game/useWitchLaughter'
import { MESSAGES, SITE_URL } from '@/locales'
import { SALEM_CHARACTERS } from '@/data/characters'
import type { MicrophoneCapture } from '@/services/microphoneService'
import type {
  TinyAsrClient,
  TinyAsrClientHandlers,
  TinyAsrProgress
} from '@/services/tinyAsrService'
import { STORAGE_KEY, createGamePinia, useGameStore } from '@/stores/gameStore'

const audioMocks = vi.hoisted(() => ({
  playCue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  stopNarration: vi.fn<() => void>(),
  playAmbient: vi.fn<() => void>(),
  stopAmbient: vi.fn<() => void>(),
  playSfx: vi.fn<(id: string) => (() => void) | undefined>(),
  isMuted: vi.fn<() => boolean>(() => false),
  toggleMute: vi.fn<() => boolean>(() => true)
}))

const wakeLockMocks = vi.hoisted(() => ({
  isWakeLockSupported: vi.fn<() => boolean>(() => true),
  isWakeLockActive: vi.fn<() => boolean>(() => false),
  requestWakeLock: vi.fn<() => Promise<boolean>>().mockResolvedValue(true),
  releaseWakeLock: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
}))

const kofiWidgetMocks = vi.hoisted(() => ({
  openKofiTipWidget: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
}))

const asrMocks = vi.hoisted(() => ({
  isSupported: vi.fn<() => boolean>(() => true),
  createClient: vi.fn<(handlers: TinyAsrClientHandlers) => TinyAsrClient>()
}))

const micMocks = vi.hoisted(() => ({
  isSupported: vi.fn<() => boolean>(() => true),
  start: vi.fn<(onChunk: (samples: Float32Array) => void) => Promise<MicrophoneCapture>>()
}))

vi.mock('@/services/tinyAsrService', () => ({
  isTinyAsrSupported: asrMocks.isSupported,
  createTinyAsrClient: asrMocks.createClient
}))

vi.mock('@/services/microphoneService', () => ({
  isMicrophoneSupported: micMocks.isSupported,
  startMicrophone: micMocks.start
}))

vi.mock('@/services/audioService', () => ({
  playCue: audioMocks.playCue,
  stopNarration: audioMocks.stopNarration,
  playAmbient: audioMocks.playAmbient,
  stopAmbient: audioMocks.stopAmbient,
  playSfx: audioMocks.playSfx,
  isMuted: audioMocks.isMuted,
  toggleMute: audioMocks.toggleMute
}))

vi.mock('@/services/wakeLockService', () => ({
  isWakeLockSupported: wakeLockMocks.isWakeLockSupported,
  isWakeLockActive: wakeLockMocks.isWakeLockActive,
  requestWakeLock: wakeLockMocks.requestWakeLock,
  releaseWakeLock: wakeLockMocks.releaseWakeLock
}))

vi.mock('@/services/kofiWidgetService', () => ({
  openKofiTipWidget: kofiWidgetMocks.openKofiTipWidget
}))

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
  await wrapper.get(`[data-character-option="${character.id}"]`).trigger('click')
  await wrapper.get('form').trigger('submit')
}

function addFourPlayers() {
  const store = useGameStore()
  for (let index = 0; index < 4; index++) {
    const character = SALEM_CHARACTERS[index]
    if (!character) throw new Error('Missing character')
    store.addPlayer(`Player ${String(index + 1)}`, character.id)
  }
}

function expectNoCharacterNames(text: string): void {
  for (const character of SALEM_CHARACTERS) {
    expect(text).not.toContain(character.name)
  }
}

function clickReplay(wrapper: VueWrapper) {
  const button = wrapper.findAll('button').find((item) => item.text() === 'Repetir audio')
  if (!button) throw new Error('Missing replay button')
  return button.trigger('click')
}

async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

function queryStatusPopover(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="player-status-popover"]')
}

function statusAction(status: 'alive' | 'eliminated'): HTMLButtonElement {
  const button = queryStatusPopover()?.querySelector<HTMLButtonElement>(
    `[data-testid="player-status-${status}"]`
  )
  if (!button) throw new Error(`Missing ${status} action`)
  return button
}

function openReveal({ withTarget = true } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  addFourPlayers()
  store.startGame()
  store.startDawn()
  store.completeDawn()
  store.startNight()
  const target = store.players[0]
  if (!target) throw new Error('Missing player')
  store.selectNightTarget(target.id)
  store.advanceNightStep()
  store.advanceNightStep()
  store.advanceNightStep()
  if (!withTarget) store.nightTargetId = null
  const wrapper = mount(App, { global: { plugins: [pinia] } })
  const click = (testId: string) => wrapper.get(`[data-testid="${testId}"]`).trigger('click')
  const replay = () => clickReplay(wrapper)
  return { store, wrapper, click, replay }
}

function openDay() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  addFourPlayers()
  store.startGame()
  store.startDawn()
  store.completeDawn()
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })
  const click = (testId: string) => wrapper.get(`[data-testid="${testId}"]`).trigger('click')
  const openChooser = async () => {
    const opener = wrapper.get<HTMLButtonElement>('[data-testid="declare-victory-button"]')
    opener.element.focus()
    await opener.trigger('click')
    await flushPromises()
    return opener.element
  }
  const chooseWinner = async (choice: string) => {
    await openChooser()
    const button = wrapper.findAll('[role="dialog"] button').find((item) => item.text() === choice)
    if (!button) throw new Error('Missing winner choice')
    await button.trigger('click')
    await flushPromises()
  }
  return { pinia, store, wrapper, click, openChooser, chooseWinner }
}

const ENDINGS = [
  {
    outcome: 'victory-villagers',
    choice: 'El pueblo',
    title: '¡Gana el pueblo!',
    message: 'Salem se ha librado de las brujas.',
    ambient: 'day',
    restart: 'restart-review',
    remaining: 4
  },
  {
    outcome: 'victory-witches',
    choice: 'Las brujas',
    title: '¡Ganan las brujas!',
    message: '¡Ay, si vieran sus caras! ¡Salem es nuestra!',
    ambient: 'night',
    restart: 'restart-empty',
    remaining: 0
  }
]

describe('App', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    setLocale('es')
    const pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    asrMocks.isSupported.mockReset().mockReturnValue(true)
    asrMocks.createClient.mockReset()
    micMocks.isSupported.mockReset().mockReturnValue(true)
    micMocks.start.mockReset()
    wakeLockMocks.isWakeLockActive.mockReturnValue(false)
    audioMocks.isMuted.mockReturnValue(false)
    audioMocks.toggleMute.mockImplementation(() => {
      const next = !audioMocks.isMuted()
      audioMocks.isMuted.mockReturnValue(next)
      return next
    })
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('distinguishes duplicate player names in lobby actions and night targets', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    await registerPlayer(wrapper, 'Ana', 0)
    await registerPlayer(wrapper, 'Ana', 1)
    await registerPlayer(wrapper, 'Beto', 2)
    await registerPlayer(wrapper, 'Clara', 3)

    const store = useGameStore()
    const first = store.players[0]
    const second = store.players[1]
    if (!first || !second) throw new Error('Missing duplicate-name players')
    expect(
      wrapper.find(`[aria-label="Quitar a Ana, ${MESSAGES.es.common.avatarLabel(1)}"]`).exists()
    ).toBe(true)
    expect(
      wrapper.find(`[aria-label="Quitar a Ana, ${MESSAGES.es.common.avatarLabel(2)}"]`).exists()
    ).toBe(true)
    const portraits = wrapper.findAll('.player-registration__player [data-character-id]')
    expect(portraits[0]?.attributes('aria-label')).toContain(MESSAGES.es.common.avatarLabel(1))
    expect(portraits[1]?.attributes('aria-label')).toContain(MESSAGES.es.common.avatarLabel(2))

    await wrapper.get('[data-testid="play-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="game-start-transition"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="start-dawn-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="dawn-complete-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="start-night-button"]').trigger('click')
    await nextTick()

    const firstTarget = wrapper.get(`[data-testid="night-target-option-${first.id}"]`)
    const secondTarget = wrapper.get(`[data-testid="night-target-option-${second.id}"]`)
    expect(firstTarget.text()).toContain('Ana')
    expect(firstTarget.text()).toContain(MESSAGES.es.common.avatarLabel(1))
    expect(secondTarget.text()).toContain('Ana')
    expect(secondTarget.text()).toContain(MESSAGES.es.common.avatarLabel(2))

    await secondTarget.trigger('click')
    await wrapper.get('[data-testid="night-witches-next"]').trigger('click')
    await nextTick()
    store.advanceNightStep()
    store.advanceNightStep()
    await nextTick()

    const revealTargetCard = wrapper.get('[data-testid="reveal-target-card"]')
    expect(revealTargetCard.text()).toContain('Ana')
    expect(revealTargetCard.text()).toContain(MESSAGES.es.common.avatarLabel(2))
    expect(revealTargetCard.text()).not.toContain(MESSAGES.es.common.avatarLabel(1))
    expect(
      revealTargetCard
        .get(`[data-character-id="${second.characterId}"]`)
        .attributes('aria-label')
    ).toContain(MESSAGES.es.common.avatarLabel(2))
    wrapper.unmount()
  })

  it('uses the same decorative moon in the header and favicon', () => {
    const pinia = createPinia()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    const moon = wrapper.get('header img')
    const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
    const favicon = page.querySelector<HTMLLinkElement>('link[rel="icon"]')

    expect(moon.attributes('src')).toBe('/moon.svg')
    expect(moon.attributes('alt')).toBe('')
    expect(favicon?.getAttribute('href')).toBe(moon.attributes('src'))
    expect(readFileSync('public/moon.svg', 'utf8')).toContain('viewBox="0 0 14 14"')
    wrapper.unmount()
  })

  it.each([
    ['en', 'Buy the Salem 1692 board game'],
    ['es', 'Comprar el juego de mesa Salem 1692'],
    ['de', 'Salem 1692 als Brettspiel kaufen']
  ] as const)('links to the physical game only in the empty lobby (%s)', async (locale, label) => {
    setLocale(locale)
    const wrapper = mount(App, { global: { plugins: [createPinia()] } })
    const selector = 'a[href="https://www.facadegames.com/products/salem-1692/"]'
    const link = wrapper.get(selector)
    expect(link.text()).toBe(label)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')

    await registerPlayer(wrapper, 'Ana', 0)
    expect(wrapper.find(selector).exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps localized information in a collapsed disclosure after registration and removes it during play', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, {
      attachTo: document.body,
      global: { plugins: [pinia] }
    })
    const info = MESSAGES.es.lobby.information
    const details = wrapper.get<HTMLDetailsElement>('[data-testid="lobby-information"]')

    expect(details.element.tagName).toBe('DETAILS')
    expect(details.element.open).toBe(false)
    expect(
      wrapper.get('.player-registration').element.compareDocumentPosition(details.element) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    const summary = details.get<HTMLElement>('summary')
    expect(summary.text()).toBe(info.title)
    expect(details.text()).toContain(MESSAGES.es.app.description)
    expect(details.findAll('li').map((item) => item.text())).toEqual(info.features)
    expect(details.findAll('dt').map((item) => item.text())).toEqual(
      info.faqs.map((item) => item.question)
    )
    expect(details.findAll('dd').map((item) => item.text())).toEqual(
      info.faqs.map((item) => item.answer)
    )

    summary.element.focus()
    expect(document.activeElement).toBe(summary.element)
    await summary.trigger('click')
    expect(details.element.open).toBe(true)

    setLocale('de')
    await nextTick()
    const deInfo = MESSAGES.de.lobby.information
    expect(summary.text()).toBe(deInfo.title)
    expect(details.text()).toContain(MESSAGES.de.app.description)
    expect(details.findAll('li').map((item) => item.text())).toEqual(deInfo.features)
    expect(details.findAll('dt').map((item) => item.text())).toEqual(
      deInfo.faqs.map((item) => item.question)
    )
    expect(details.element.open).toBe(true)

    addFourPlayers()
    const store = useGameStore(pinia)
    store.startGame()
    await nextTick()
    expect(wrapper.find('[data-testid="lobby-information"]').exists()).toBe(false)
    store.startDawn()
    store.completeDawn()
    await nextTick()
    expect(wrapper.find('[data-testid="lobby-information"]').exists()).toBe(false)
    store.resetGame()
    await nextTick()
    expect(wrapper.get<HTMLDetailsElement>('[data-testid="lobby-information"]').element.open).toBe(
      false
    )
    wrapper.unmount()
  })

  it('mounts the GameMasterView and runs end-to-end Crier flow from lobby through day and night', async () => {
    vi.useFakeTimers()
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, {
      global: {
        plugins: [pinia]
      }
    })
    const store = useGameStore()

    expect(wrapper.text()).toContain('Salem 1692')
    expect(wrapper.find('[aria-label="Aldea de Salem 1692"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="wake-lock-indicator"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="settings-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="mute-toggle"]').exists()).toBe(false)
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('day')

    // Toggle mute inside settings
    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    expect(wrapper.get('[data-testid="mute-toggle"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('[data-testid="mute-toggle"]').trigger('click')
    expect(audioMocks.toggleMute).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="mute-toggle"]').attributes('aria-pressed')).toBe('false')
    await wrapper.get('[data-testid="mute-toggle"]').trigger('click')
    await wrapper.get('[aria-label="Cerrar"]').trigger('click')
    await nextTick()

    // Register 4 players and start game
    await registerPlayer(wrapper, 'Ana', 0)
    await registerPlayer(wrapper, 'Beto', 1)
    await registerPlayer(wrapper, 'Clara', 2)
    await registerPlayer(wrapper, 'Diego', 3)

    wakeLockMocks.isWakeLockActive.mockReturnValue(true)
    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="play-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('gathering')
    expect(audioMocks.playSfx).toHaveBeenCalledWith('start')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('welcome')
    expect(audioMocks.playCue).toHaveBeenCalledWith('welcome')
    expect(wakeLockMocks.requestWakeLock).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="wake-lock-indicator"]').text()).toContain('Pantalla activa')
    expect(wrapper.find('[data-testid="game-start-transition"]').exists()).toBe(true)

    // Skip transition overlay by clicking it
    await wrapper.get('[data-testid="game-start-transition"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="game-start-transition"]').exists()).toBe(false)

    // Gathering village roster and Iniciar El Alba button
    const gatheringCard = wrapper.get('[data-testid="gathering-card"]')
    const stage = wrapper.get('.game-master__stage')
    const village = stage.get('.miniature-village')
    for (const name of ['Ana', 'Beto', 'Clara', 'Diego']) {
      expect(gatheringCard.text()).not.toContain(name)
      expect(village.text()).toContain(name)
    }
    expect(village.findAll('.villager-sprite__name').map((node) => node.text())).toEqual([
      'Ana',
      'Beto',
      'Clara',
      'Diego'
    ])
    expect(gatheringCard.find('ul').exists()).toBe(false)
    expect(gatheringCard.find('.villager-sprite').exists()).toBe(false)
    expect(gatheringCard.get('.game-master__hint').text()).toBe(
      MESSAGES.es.gameMaster.gatheringHint
    )
    expect(stage.get('[data-testid="village-players-count"]').text()).toBe(
      MESSAGES.es.common.playersCount(4)
    )
    expect(gatheringCard.find('[data-testid="village-players-count"]').exists()).toBe(false)
    expect(gatheringCard.text()).not.toContain(MESSAGES.es.common.playersCount(4))
    expectNoCharacterNames(gatheringCard.text())

    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="start-dawn-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('dawn')
    expect(wrapper.find('[data-testid="village-players-count"]').exists()).toBe(false)
    expect(audioMocks.playSfx).toHaveBeenCalledWith('dawn')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(audioMocks.playCue).toHaveBeenCalledWith('dawn-witches')
    expect(wrapper.get('[role="dialog"]').text()).toContain('El Alba · Brujas')

    // Single-step Dawn completes into Day
    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="dawn-complete-button"]').trigger('click')
    await nextTick()

    expect(store.phase).toBe('day')
    expect(wrapper.find('[data-testid="village-players-count"]').exists()).toBe(false)
    expect(audioMocks.playSfx).toHaveBeenCalledWith('day')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('day')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="day-accuse-submit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="open-constable-reassign"]').exists()).toBe(false)

    // Night cycle: Witches -> Constable -> Confession -> Reveal -> Day
    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="start-night-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('night-witches')
    expect(audioMocks.playSfx).toHaveBeenCalledWith('night')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Noche 1 · Brujas')
    expectNoCharacterNames(wrapper.get('[role="dialog"]').text())

    const witchTarget = store.players[2]
    if (!witchTarget) {
      throw new Error('Missing third player')
    }

    await wrapper.get(`[data-testid="night-target-option-${witchTarget.id}"]`).trigger('click')
    await nextTick()
    expect(store.nightTargetId).toBe(witchTarget.id)

    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="night-witches-next"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('night-constable')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Noche 1 · Alguacil')
    expect(wrapper.find('[data-testid="night-constable-next"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="night-constable-timer"]').text()).toContain('8 s')

    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    vi.advanceTimersByTime(8_000)
    await nextTick()
    expect(store.phase).toBe('night-confession')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Noche 1 · Confesión')

    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="night-reveal-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('reveal')
    expect(audioMocks.playSfx).toHaveBeenCalledWith('reveal')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('night')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Amanecer · Noche 1')

    const revealTargetCard = wrapper.get('[data-testid="reveal-target-card"]')
    expect(revealTargetCard.text()).toContain(witchTarget.name)
    expectNoCharacterNames(revealTargetCard.text())
    expect(
      revealTargetCard.find(`[data-character-id="${witchTarget.characterId}"]`).exists()
    ).toBe(true)
    expect(wrapper.get('[data-testid="reveal-fate-badge"]').text()).toContain('Sin marcar')

    await wrapper.get('[data-testid="reveal-continue-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('reveal')
    expect(wrapper.get('[data-testid="reveal-fate-error"]').text()).toBe(
      'Marca si la víctima se salva o muere antes de continuar.'
    )

    await wrapper.get('[data-testid="reveal-fate-died"]').trigger('click')
    await nextTick()
    expect(store.nightTargetFate).toBe('died')
    expect(witchTarget.alive).toBe(false)
    expect(wrapper.get('[data-testid="reveal-fate-badge"]').text()).toContain('Eliminada')
    expect(
      wrapper
        .get('[data-testid="reveal-target-card"]')
        .find(`[data-character-id="${witchTarget.characterId}"]`)
        .attributes('data-alive')
    ).toBe('false')

    audioMocks.playAmbient.mockClear()
    audioMocks.playSfx.mockClear()
    await wrapper.get('[data-testid="reveal-continue-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('day')
    expect(store.nightTargetId).toBeNull()
    expect(store.nightTargetFate).toBeNull()
    expect(audioMocks.playSfx).toHaveBeenCalledWith('day')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('day')

    // Nueva partida returns to lobby and releases wake lock
    wakeLockMocks.isWakeLockActive.mockReturnValue(false)
    audioMocks.playAmbient.mockClear()
    await wrapper.get('[data-testid="new-game-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('day')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Volver al inicio descarta el grupo.')
    await wrapper.get('[data-testid="restart-empty"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('lobby')
    expect(audioMocks.playAmbient).toHaveBeenCalledWith('day')
    expect(store.players).toHaveLength(0)
    expect(wakeLockMocks.releaseWakeLock).toHaveBeenCalled()
  })

  it('cancels restart or keeps the roster for character review', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    store.startGame()
    const roster = store.players.map((player) => ({ ...player }))
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })
    const opener = wrapper.get('[data-testid="new-game-button"]')
    ;(opener.element as HTMLElement).focus()
    await opener.trigger('click')
    await nextTick()
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })
    expect(store.phase).toBe('gathering')
    expect(store.players).toEqual(roster)
    await opener.trigger('click')
    await wrapper.get('[data-testid="restart-review"]').trigger('click')
    expect(store.phase).toBe('lobby')
    expect(store.players).toEqual(roster)
    expect(wrapper.text()).toContain('Revisa los avatares')
    expect(wrapper.find('form').exists()).toBe(false)
    wrapper.unmount()
  })

  it('laughs 120-300 seconds apart only while the day is audible', async () => {
    vi.useFakeTimers()
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    const laughs = () => audioMocks.playSfx.mock.calls.filter(([id]) => id === 'witch-laugh').length
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    const toggleMute = async () => {
      await wrapper.get('[data-testid="settings-button"]').trigger('click')
      await nextTick()
      await wrapper.get('[data-testid="mute-toggle"]').trigger('click')
      await wrapper.get('[aria-label="Cerrar"]').trigger('click')
      await nextTick()
    }

    await vi.advanceTimersByTimeAsync(600_000)
    expect(laughs()).toBe(0)

    addFourPlayers()
    store.startGame()
    store.startDawn()
    store.completeDawn()
    await nextTick()
    audioMocks.playAmbient.mockClear()
    audioMocks.stopNarration.mockClear()

    await vi.advanceTimersByTimeAsync(119_999)
    expect(laughs()).toBe(0)
    random.mockReturnValue(0.5)
    await vi.advanceTimersByTimeAsync(1)
    expect(laughs()).toBe(1)

    random.mockReturnValue(1)
    await vi.advanceTimersByTimeAsync(119_999)
    expect(laughs()).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(laughs()).toBe(1)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(laughs()).toBe(2)
    await vi.advanceTimersByTimeAsync(299_999)
    expect(laughs()).toBe(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(laughs()).toBe(3)
    expect(audioMocks.playAmbient).not.toHaveBeenCalled()
    expect(audioMocks.stopNarration).not.toHaveBeenCalled()

    stopLaugh.mockClear()
    await toggleMute()
    expect(stopLaugh).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(laughs()).toBe(3)

    random.mockReturnValue(0)
    await toggleMute()
    await vi.advanceTimersByTimeAsync(60_000)
    await toggleMute()
    await toggleMute()
    await vi.advanceTimersByTimeAsync(119_999)
    expect(laughs()).toBe(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(laughs()).toBe(4)

    stopLaugh.mockClear()
    store.startNight()
    await nextTick()
    expect(stopLaugh).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(laughs()).toBe(4)

    store.resetGame()
    await nextTick()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(laughs()).toBe(4)
    wrapper.unmount()
  })

  it('starts a fresh laugh interval for a restored day and cancels it on unmount', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    addFourPlayers()
    store.startGame()
    store.startDawn()
    store.completeDawn()
    const wrapper = mount(App, { global: { plugins: [pinia] } })

    await vi.advanceTimersByTimeAsync(120_000)
    expect(audioMocks.playSfx).toHaveBeenCalledExactlyOnceWith('witch-laugh')

    wrapper.unmount()
    expect(stopLaugh).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(audioMocks.playSfx).toHaveBeenCalledTimes(1)
  })

  it('wires the witch voice experiment from Settings loading through Day trigger and pause', async () => {
    vi.useFakeTimers()
    setLocale('en')
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const stopLaugh = vi.fn<() => void>()
    audioMocks.playSfx.mockReturnValue(stopLaugh)
    const laughs = () => audioMocks.playSfx.mock.calls.filter(([id]) => id === 'witch-laugh').length

    let handlers: TinyAsrClientHandlers | undefined
    let onProgress: ((progress: TinyAsrProgress) => void) | undefined
    let resolvePrepare!: () => void
    const preparePromise = new Promise<void>((resolve) => {
      resolvePrepare = resolve
    })
    let resolveStart!: () => void
    const startPromise = new Promise<void>((resolve) => {
      resolveStart = resolve
    })
    const micCapture: MicrophoneCapture = { stop: vi.fn<() => void>() }
    let resolveMic!: (capture: MicrophoneCapture) => void
    const micPromise = new Promise<MicrophoneCapture>((resolve) => {
      resolveMic = resolve
    })
    const prepareMock = vi.fn<TinyAsrClient['prepare']>((_locale, progress) => {
      onProgress = progress
      return preparePromise
    })
    const startMock = vi.fn<TinyAsrClient['start']>(() => startPromise)
    const stopMock = vi.fn<TinyAsrClient['stop']>().mockResolvedValue(undefined)
    const disposeMock = vi.fn<() => void>()
    const client: TinyAsrClient = {
      prepare: prepareMock,
      start: startMock,
      pushAudio: vi.fn<TinyAsrClient['pushAudio']>(),
      stop: stopMock,
      dispose: disposeMock
    }
    asrMocks.createClient.mockImplementation((clientHandlers) => {
      handlers = clientHandlers
      return client
    })
    micMocks.start.mockImplementation(() => micPromise)

    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })
    const openSettings = async () => {
      await wrapper.get('[data-testid="settings-button"]').trigger('click')
      await nextTick()
    }
    const closeSettings = async () => {
      await wrapper.get('[aria-label="Close"]').trigger('click')
      await nextTick()
    }

    await openSettings()
    const toggle = () => wrapper.get('[data-testid="witch-voice-toggle"]')
    expect(toggle().attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('[data-testid="witch-voice-settings-status"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="witch-voice-settings-error"]').exists()).toBe(false)

    await toggle().trigger('click')
    await flush()
    expect(toggle().attributes('aria-pressed')).toBe('true')
    expect(toggle().attributes('aria-label')).toBe(MESSAGES.en.settings.witchVoiceToggleLabel)
    expect(asrMocks.createClient).toHaveBeenCalledTimes(1)
    expect(prepareMock).toHaveBeenCalledWith('en', expect.any(Function))
    const loading = wrapper.get('[data-testid="witch-voice-settings-status"]')
    expect(loading.attributes('role')).toBe('status')
    expect(loading.text()).toBe('Downloading speech model… 0%')

    onProgress?.({ loadedBytes: 42, totalBytes: 100 })
    await nextTick()
    expect(wrapper.get('[data-testid="witch-voice-settings-status"]').text()).toBe(
      'Downloading speech model… 42%'
    )
    onProgress?.({ loadedBytes: 42, totalBytes: null })
    await nextTick()
    expect(wrapper.get('[data-testid="witch-voice-settings-status"]').text()).toBe(
      'Downloading speech model…'
    )
    onProgress?.({ loadedBytes: 42, totalBytes: 100 })
    await nextTick()

    resolvePrepare()
    await flush()
    expect(wrapper.get('[data-testid="witch-voice-settings-status"]').text()).toBe(
      MESSAGES.en.settings.witchVoiceReady
    )
    expect(startMock).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()

    await closeSettings()
    addFourPlayers()
    store.startGame()
    store.startDawn()
    store.completeDawn()
    await flush()

    const badge = () => wrapper.get('[data-testid="witch-voice-badge"]')
    const text = () => wrapper.get('[data-testid="witch-voice-text"]')
    expect(wrapper.get('[data-testid="witch-voice-status"]').attributes('role')).toBe('status')
    expect(badge().text()).toBe('Preparing')
    expect(badge().classes()).toContain('sal-badge--neutral')
    expect(text().text()).toBe('Starting microphone…')
    expect(startMock).toHaveBeenCalledTimes(1)
    expect(micMocks.start).not.toHaveBeenCalled()

    resolveStart()
    await flush()
    expect(micMocks.start).toHaveBeenCalledTimes(1)
    expect(badge().text()).toBe('Preparing')
    expect(text().text()).toBe('Starting microphone…')

    resolveMic(micCapture)
    await flush()
    expect(badge().text()).toBe('Listening')
    expect(badge().classes()).toContain('sal-badge--success')
    expect(text().text()).toBe('“witch” heard 0 of 3 times')

    handlers?.onWords(['witch'])
    await nextTick()
    expect(text().text()).toBe('“witch” heard 1 of 3 times')
    expect(laughs()).toBe(0)

    handlers?.onWords(['witches', 'WITCH'])
    await flush()
    expect(laughs()).toBe(1)
    expect(stopMock).toHaveBeenCalled()
    expect(micCapture.stop).toHaveBeenCalled()
    expect(badge().text()).toBe('Laughing')
    expect(badge().classes()).toContain('sal-badge--accent')
    expect(text().text()).toBe('Listening resumes after the laugh.')

    await vi.advanceTimersByTimeAsync(WITCH_LAUGH_COOLDOWN_MS)
    await flush()
    expect(startMock).toHaveBeenCalledTimes(2)
    expect(micMocks.start).toHaveBeenCalledTimes(2)
    expect(badge().text()).toBe('Listening')
    expect(text().text()).toBe('“witch” heard 0 of 3 times')

    await openSettings()
    await wrapper.get('[data-testid="mute-toggle"]').trigger('click')
    await flush()
    await closeSettings()
    expect(badge().text()).toBe('Paused')
    expect(badge().classes()).toContain('sal-badge--neutral')
    expect(text().text()).toBe('Audio is muted — voice trigger paused.')

    wrapper.unmount()
    expect(disposeMock).toHaveBeenCalled()
  })

  it('shows neutral download progress in the Day card while the speech model loads', async () => {
    setLocale('en')
    let onProgress: ((progress: TinyAsrProgress) => void) | undefined
    const startMock = vi.fn<TinyAsrClient['start']>().mockResolvedValue(undefined)
    const client: TinyAsrClient = {
      prepare: vi.fn<TinyAsrClient['prepare']>((_locale, progress) => {
        onProgress = progress
        return new Promise<void>(() => undefined)
      }),
      start: startMock,
      pushAudio: vi.fn<TinyAsrClient['pushAudio']>(),
      stop: vi.fn<TinyAsrClient['stop']>().mockResolvedValue(undefined),
      dispose: vi.fn<() => void>()
    }
    asrMocks.createClient.mockReturnValue(client)

    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    addFourPlayers()
    store.startGame()
    store.startDawn()
    store.completeDawn()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    await nextTick()

    expect(wrapper.find('[data-testid="witch-voice-status"]').exists()).toBe(false)

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="witch-voice-toggle"]').trigger('click')
    await nextTick()
    onProgress?.({ loadedBytes: 42, totalBytes: 100 })
    await nextTick()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    await nextTick()

    const badge = wrapper.get('[data-testid="witch-voice-badge"]')
    expect(badge.text()).toBe('Preparing')
    expect(badge.classes()).toContain('sal-badge--neutral')
    expect(wrapper.get('[data-testid="witch-voice-text"]').text()).toBe(
      'Downloading speech model… 42% · timer active'
    )

    onProgress?.({ loadedBytes: 42, totalBytes: null })
    await nextTick()
    expect(wrapper.get('[data-testid="witch-voice-text"]').text()).toBe(
      'Downloading speech model…'
    )
    expect(startMock).not.toHaveBeenCalled()
    expect(micMocks.start).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('falls back to a warning status and the random timer when the microphone fails', async () => {
    vi.useFakeTimers()
    setLocale('en')
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const client: TinyAsrClient = {
      prepare: vi.fn<TinyAsrClient['prepare']>().mockResolvedValue(undefined),
      start: vi.fn<TinyAsrClient['start']>().mockResolvedValue(undefined),
      pushAudio: vi.fn<TinyAsrClient['pushAudio']>(),
      stop: vi.fn<TinyAsrClient['stop']>().mockResolvedValue(undefined),
      dispose: vi.fn<() => void>()
    }
    asrMocks.createClient.mockReturnValue(client)
    micMocks.start.mockRejectedValue(new Error('Permission denied'))
    const laughs = () => audioMocks.playSfx.mock.calls.filter(([id]) => id === 'witch-laugh').length

    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { global: { plugins: [pinia] } })

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="witch-voice-toggle"]').trigger('click')
    await flush()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    await nextTick()

    addFourPlayers()
    store.startGame()
    store.startDawn()
    store.completeDawn()
    await flush()

    expect(micMocks.start).toHaveBeenCalledTimes(1)
    const badge = wrapper.get('[data-testid="witch-voice-badge"]')
    expect(badge.text()).toBe('Fallback')
    expect(badge.classes()).toContain('sal-badge--warning')
    expect(wrapper.get('[data-testid="witch-voice-text"]').text()).toBe(
      'Voice trigger unavailable — random timer active.'
    )

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    const alert = wrapper.get('[data-testid="witch-voice-settings-error"]')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toBe(
      'Microphone access failed. The random laugh timer stays active.'
    )
    expect(wrapper.find('[data-testid="witch-voice-settings-status"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Permission denied')
    await wrapper.get('[aria-label="Close"]').trigger('click')
    await nextTick()

    await vi.advanceTimersByTimeAsync(119_999)
    expect(laughs()).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(laughs()).toBe(1)
    wrapper.unmount()
  })

  it('asks about witch affiliation only when the fate changes to death', async () => {
    const { store, wrapper, click, replay } = openReveal()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')
    audioMocks.playCue.mockClear()

    await click('reveal-fate-saved')
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    await click('reveal-fate-died')
    await click('reveal-fate-died')
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-witch-history')
    await replay()
    expect(audioMocks.playCue).toHaveBeenCalledTimes(2)
    expect(audioMocks.playCue).toHaveBeenLastCalledWith('reveal-witch-history')

    audioMocks.playCue.mockClear()
    audioMocks.stopNarration.mockClear()
    await click('reveal-fate-saved')
    expect(audioMocks.stopNarration).toHaveBeenCalled()
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    await replay()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')

    audioMocks.playCue.mockClear()
    await click('reveal-fate-died')
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-witch-history')

    audioMocks.playCue.mockClear()
    audioMocks.stopNarration.mockClear()
    await click('settings-button')
    await nextTick()
    await click('mute-toggle')
    await click('mute-toggle')
    await wrapper.get('[aria-label="Cerrar"]').trigger('click')
    await nextTick()
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    await click('reveal-continue-button')
    expect(store.phase).toBe('day')
    expect(audioMocks.stopNarration).toHaveBeenCalled()
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not ask about affiliation on a failed update, reload or missing target', async () => {
    const { store, wrapper, click } = openReveal()
    audioMocks.playCue.mockClear()
    const failedUpdate = vi
      .spyOn(store, 'setNightTargetFate')
      .mockReturnValue({ ok: false, error: 'fateOnlyDuringReveal' })
    await click('reveal-fate-died')
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    failedUpdate.mockRestore()

    await click('reveal-fate-died')
    wrapper.unmount()
    audioMocks.playCue.mockClear()
    const pinia = createPinia()
    const reloaded = mount(App, { global: { plugins: [pinia] } })
    expect(useGameStore(pinia).nightTargetFate).toBe('died')
    await reloaded.get('[data-testid="reveal-fate-died"]').trigger('click')
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    await clickReplay(reloaded)
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-witch-history')
    audioMocks.playCue.mockClear()
    await reloaded.get('[data-testid="reveal-fate-saved"]').trigger('click')
    await clickReplay(reloaded)
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')
    reloaded.unmount()

    localStorage.clear()
    audioMocks.playCue.mockClear()
    const empty = openReveal({ withTarget: false })
    expect(empty.wrapper.find('[data-testid="reveal-fate-died"]').exists()).toBe(false)
    await empty.replay()
    expect(audioMocks.playCue).not.toHaveBeenCalledWith('reveal-witch-history')
    empty.wrapper.unmount()
  })

  it('keeps a restored saved victim silent on reload with manual replay, while unmarked still autoplays', async () => {
    const { wrapper, click } = openReveal()
    await click('reveal-fate-saved')
    wrapper.unmount()

    audioMocks.playCue.mockClear()
    const savedPinia = createPinia()
    const reloadedSaved = mount(App, { global: { plugins: [savedPinia] } })
    expect(useGameStore(savedPinia).nightTargetFate).toBe('saved')
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    await clickReplay(reloadedSaved)
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')
    reloadedSaved.unmount()

    localStorage.clear()
    const unmarked = openReveal()
    unmarked.wrapper.unmount()

    audioMocks.playCue.mockClear()
    const unmarkedPinia = createPinia()
    const reloadedUnmarked = mount(App, { global: { plugins: [unmarkedPinia] } })
    expect(useGameStore(unmarkedPinia).nightTargetFate).toBeNull()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')
    reloadedUnmarked.unmount()
  })

  it('cancels the winner choice without changing play and restores focus', async () => {
    const { store, wrapper, openChooser } = openDay()
    audioMocks.playCue.mockClear()
    const cancellations = [
      () => wrapper.get('[aria-label="Cerrar"]').trigger('click'),
      () => wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' }),
      () => wrapper.get('.sal-modal__backdrop').trigger('click')
    ]

    for (const cancel of cancellations) {
      const opener = await openChooser()
      const dialog = wrapper.get('[role="dialog"]')
      expect(dialog.text()).toContain('¿Quién ganó?')
      expect(dialog.text()).toContain('Elige un bando para terminar la partida.')
      expect(dialog.element.contains(document.activeElement)).toBe(true)

      await cancel()
      await flushPromises()
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
      expect(document.activeElement).toBe(opener)
    }

    expect(store.phase).toBe('day')
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it.each(ENDINGS)('announces $outcome once, keeps it on reload and restarts', async (ending) => {
    vi.useFakeTimers()
    const { pinia, store, wrapper, chooseWinner } = openDay()
    audioMocks.playCue.mockClear()
    audioMocks.playSfx.mockClear()
    audioMocks.stopNarration.mockClear()
    audioMocks.playAmbient.mockClear()

    await chooseWinner(ending.choice)

    const expectResult = (view: VueWrapper) => {
      const heading = view.findAll('h2').find((item) => item.text() === ending.title)
      expect(heading).toBeDefined()
      expect(view.text()).toContain(ending.message)
      expect(view.text()).toContain('Fin de partida')
      expect(view.text()).toContain('Player 4')
      expect(view.find('[role="dialog"]').exists()).toBe(false)
      expect(view.find('[data-testid="start-night-button"]').exists()).toBe(false)
      expect(view.find('[data-testid="declare-victory-button"]').exists()).toBe(false)
      expect(view.get('[data-backdrop-sky]').attributes('data-backdrop-sky')).toBe(ending.ambient)
      return heading?.element
    }

    expect(store.phase).toBe(ending.outcome)
    expect(document.activeElement).toBe(expectResult(wrapper))
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith(ending.outcome)
    expect(audioMocks.stopNarration).not.toHaveBeenCalled()
    expect(audioMocks.playAmbient).toHaveBeenLastCalledWith(ending.ambient)
    await vi.advanceTimersByTimeAsync(600_000)
    expect(audioMocks.playSfx).not.toHaveBeenCalled()

    wrapper.unmount()
    audioMocks.playCue.mockClear()
    audioMocks.playAmbient.mockClear()
    const reloaded = mount(App, { global: { plugins: [pinia] } })
    expectResult(reloaded)
    expect(audioMocks.playAmbient).toHaveBeenLastCalledWith(ending.ambient)
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    audioMocks.stopNarration.mockClear()
    await reloaded.get('[data-testid="new-game-button"]').trigger('click')
    await reloaded.get(`[data-testid="${ending.restart}"]`).trigger('click')
    await flushPromises()
    expect(audioMocks.stopNarration).toHaveBeenCalled()
    expect(store.phase).toBe('lobby')
    expect(store.players).toHaveLength(ending.remaining)
    expect(reloaded.text()).not.toContain(ending.title)
    reloaded.unmount()
  })

  it.each(ENDINGS)('shows the $outcome result while muted', async (ending) => {
    const { wrapper, click, chooseWinner } = openDay()
    await click('settings-button')
    await nextTick()
    await click('mute-toggle')
    expect(wrapper.get('[data-testid="mute-toggle"]').attributes('aria-pressed')).toBe('false')
    await wrapper.get('[aria-label="Cerrar"]').trigger('click')
    await nextTick()
    await chooseWinner(ending.choice)

    expect(wrapper.text()).toContain(ending.title)
    expect(wrapper.text()).toContain(ending.message)
    wrapper.unmount()
  })

  it('plays nothing when the saved phase is invalid', async () => {
    vi.useFakeTimers()
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ phase: 'victory-nobody', players: [], nightNumber: 1 })
    )
    const pinia = createPinia()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    await vi.advanceTimersByTimeAsync(600_000)

    expect(useGameStore(pinia).phase).toBe('lobby')
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('restores a deferred save once on mount without cues or storage writes', async () => {
    const seedPinia = createPinia()
    setActivePinia(seedPinia)
    const seed = useGameStore()
    addFourPlayers()
    seed.startGame()
    seed.startDawn()
    seed.completeDawn()
    expect(seed.phase).toBe('day')
    vi.clearAllMocks()
    wakeLockMocks.isWakeLockActive.mockReturnValue(false)
    audioMocks.isMuted.mockReturnValue(false)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    const pinia = createGamePinia({ deferRestore: true })
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    const store = useGameStore(pinia)

    expect(store.phase).toBe('day')
    expect(store.players).toHaveLength(4)
    expect(store.restore()).toBe(false)
    expect(setItem).not.toHaveBeenCalled()
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    expect(audioMocks.playAmbient).toHaveBeenCalledExactlyOnceWith('day')
    expect(wakeLockMocks.requestWakeLock).toHaveBeenCalledTimes(1)

    await nextTick()
    expect(wrapper.find('[data-testid="start-night-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="game-start-transition"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('restores a gathering save without replaying start cues or welcome', async () => {
    const seedPinia = createPinia()
    setActivePinia(seedPinia)
    const seed = useGameStore()
    addFourPlayers()
    seed.startGame()
    vi.clearAllMocks()
    wakeLockMocks.isWakeLockActive.mockReturnValue(false)
    audioMocks.isMuted.mockReturnValue(false)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    const pinia = createGamePinia({ deferRestore: true })
    setActivePinia(pinia)
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    const store = useGameStore(pinia)

    expect(store.phase).toBe('gathering')
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    expect(audioMocks.playSfx).not.toHaveBeenCalled()
    expect(audioMocks.playAmbient).toHaveBeenCalledExactlyOnceWith('welcome')
    expect(setItem).not.toHaveBeenCalled()

    await nextTick()
    expect(wrapper.find('[data-testid="gathering-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="game-start-transition"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens the Salem 1692 rules guide from the settings dialog', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, {
      global: {
        plugins: [pinia]
      }
    })

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="rules-button"]').trigger('click')
    await nextTick()

    const dialogs = wrapper.findAll('[role="dialog"]')
    expect(dialogs).toHaveLength(1)
    const dialog = dialogs[0]
    if (!dialog) throw new Error('Expected rules dialog')
    expect(dialog.text()).toContain('Guía de Salem 1692')
    expect(dialog.text()).toContain('Confesión')
    expect(dialog.get('a').attributes('href')).toContain('ultraboardgames.com/salem/game-rules.php')
  })

  it('plays the welcome once and lets players enable it for one more game', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    const toggle = () => wrapper.get('[data-testid="welcome-toggle"]')
    expect(toggle().attributes('aria-pressed')).toBe('true')

    store.startGame()
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledWith('welcome')
    store.resetGame()
    await nextTick()
    expect(toggle().attributes('aria-pressed')).toBe('false')

    await toggle().trigger('click')
    expect(toggle().attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
    const reloaded = mount(App, { global: { plugins: [pinia] } })
    expect(reloaded.get('[data-testid="welcome-toggle"]').attributes('aria-pressed')).toBe('true')
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    audioMocks.playCue.mockClear()
    store.startGame()
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledWith('welcome')
    store.resetGame()
    await nextTick()
    expect(reloaded.get('[data-testid="welcome-toggle"]').attributes('aria-pressed')).toBe('false')
    reloaded.unmount()
    const restored = mount(App, { global: { plugins: [pinia] } })
    await nextTick()
    expect(restored.get('[data-testid="welcome-toggle"]').attributes('aria-pressed')).toBe('false')
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    audioMocks.playCue.mockClear()
    store.startGame()
    await nextTick()
    expect(audioMocks.playCue).not.toHaveBeenCalledWith('welcome')
    restored.unmount()
  })

  it('keeps the welcome enabled if the game starts muted', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { global: { plugins: [pinia] } })
    for (let index = 0; index < 4; index++) {
      const character = SALEM_CHARACTERS[index]
      if (!character) throw new Error('Missing character')
      store.addPlayer(`Player ${String(index + 1)}`, character.id)
    }
    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="mute-toggle"]').trigger('click')
    await wrapper.get('[aria-label="Cerrar"]').trigger('click')
    await nextTick()
    store.startGame()
    await nextTick()
    expect(audioMocks.playCue).not.toHaveBeenCalledWith('welcome')
    store.resetGame()
    await nextTick()
    expect(wrapper.get('[data-testid="welcome-toggle"]').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  it('toggles fullscreen from the header button and syncs with fullscreenchange', async () => {
    let activeElement: Element | null = null
    const requestFullscreen = vi.fn<() => Promise<void>>(() => {
      activeElement = document.documentElement
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    const exitFullscreenMock = vi.fn<() => Promise<void>>(() => {
      activeElement = null
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })

    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => activeElement
    })
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen
    })
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreenMock
    })

    try {
      const pinia = createPinia()
      setActivePinia(pinia)
      const wrapper = mount(App, { global: { plugins: [pinia] } })
      await nextTick()
      const button = () => wrapper.get('[data-testid="fullscreen-toggle"]')

      expect(button().attributes('aria-pressed')).toBe('false')
      expect(button().attributes('aria-label')).toBe('Pantalla completa')

      await button().trigger('click')
      await flushPromises()
      expect(requestFullscreen).toHaveBeenCalledTimes(1)
      expect(button().attributes('aria-pressed')).toBe('true')
      expect(button().attributes('aria-label')).toBe('Salir de pantalla completa')

      await button().trigger('click')
      await flushPromises()
      expect(exitFullscreenMock).toHaveBeenCalledTimes(1)
      expect(button().attributes('aria-pressed')).toBe('false')
      expect(button().attributes('aria-label')).toBe('Pantalla completa')

      activeElement = document.documentElement
      document.dispatchEvent(new Event('fullscreenchange'))
      await nextTick()
      expect(button().attributes('aria-pressed')).toBe('true')

      wrapper.unmount()
    } finally {
      Reflect.deleteProperty(document, 'fullscreenEnabled')
      Reflect.deleteProperty(document, 'fullscreenElement')
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
      Reflect.deleteProperty(document, 'exitFullscreen')
    }
  })

  it('attaches browser effects on mount and cleans them up without duplicates', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    })

    try {
      const add = vi.spyOn(document, 'addEventListener')
      const remove = vi.spyOn(document, 'removeEventListener')
      const pinia = createPinia()
      setActivePinia(pinia)

      const wrapper = mount(App, { global: { plugins: [pinia] } })
      await nextTick()
      expect(add.mock.calls.filter(([type]) => type === 'fullscreenchange')).toHaveLength(1)
      wrapper.unmount()
      expect(remove.mock.calls.filter(([type]) => type === 'fullscreenchange')).toHaveLength(1)
      expect(audioMocks.stopNarration).toHaveBeenCalled()
      expect(audioMocks.stopAmbient).toHaveBeenCalled()
      expect(wakeLockMocks.releaseWakeLock).toHaveBeenCalled()

      const remounted = mount(App, { global: { plugins: [pinia] } })
      await nextTick()
      expect(add.mock.calls.filter(([type]) => type === 'fullscreenchange')).toHaveLength(2)
      remounted.unmount()
      expect(remove.mock.calls.filter(([type]) => type === 'fullscreenchange')).toHaveLength(2)
    } finally {
      Reflect.deleteProperty(document, 'fullscreenEnabled')
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    }
  })

  it('hides the fullscreen button when the Fullscreen API is unsupported', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false })

    try {
      const pinia = createPinia()
      setActivePinia(pinia)
      const wrapper = mount(App, { global: { plugins: [pinia] } })
      await nextTick()
      expect(wrapper.find('[data-testid="fullscreen-toggle"]').exists()).toBe(false)
      wrapper.unmount()
    } finally {
      Reflect.deleteProperty(document, 'fullscreenEnabled')
    }
  })

  it('switches locales live without losing drafts, pending errors, literal player names, or game state', async () => {
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { global: { plugins: [pinia] } })

    expect(wrapper.text()).toContain('Player registration')
    expect(wrapper.get('[data-testid="welcome-toggle"]').text()).toBe('YES')

    // Register a player with HTML-like characters as literal text
    await registerPlayer(wrapper, '<b>Ana</b>', 0)
    const registeredId = store.players[0]?.id
    expect(wrapper.get('.player-registration__player-name').text()).toBe('<b>Ana</b>')
    expect(wrapper.find('.player-registration__player-name b').exists()).toBe(false)

    // Leave a draft name and trigger a pending validation error
    await wrapper.get('input').setValue('DraftName')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toBe('Choose an avatar.')

    // Switch live to German
    setLocale('de')
    await nextTick()

    expect(window.location.pathname).toBe('/de/')
    expect(document.documentElement.lang).toBe('de')
    expect(document.title).toBe('Salem 1692 · Spielleiter')
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `${SITE_URL}/de/`
    )
    expect(wrapper.text()).toContain('Spieler anmelden')
    expect(wrapper.text()).toContain('Wähle deinen Avatar')
    expect(wrapper.text()).toContain(
      'Dein Avatar dient nur zur Anzeige. Deine Karte bestimmt deinen Charakter.'
    )
    expect(wrapper.get('[data-testid="welcome-toggle"]').text()).toBe('JA')
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('DraftName')
    expect(wrapper.get('[role="alert"]').text()).toBe('Wähle einen Avatar.')
    expect(store.players[0]?.id).toBe(registeredId)
    expect(wrapper.get('.player-registration__player-name').text()).toBe('<b>Ana</b>')
    expect(wrapper.find('.player-registration__player-name b').exists()).toBe(false)

    // Open guide in German from settings and verify shared close label
    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await nextTick()
    await wrapper.get('[data-testid="rules-button"]').trigger('click')
    await nextTick()
    expect(wrapper.get('[role="dialog"]').text()).toContain('Salem 1692 Anleitung')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Büttel')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Schwarze Katze')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Gerichtskarte')
    expect(wrapper.find('button[aria-label="Schließen"]').exists()).toBe(true)

    // Switch live to Spanish while modal is open
    setLocale('es')
    await nextTick()
    expect(window.location.pathname).toBe('/es/')
    expect(document.documentElement.lang).toBe('es')
    expect(document.title).toBe('Salem 1692 · Narrador')
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `${SITE_URL}/es/`
    )
    expect(wrapper.get('[role="dialog"]').text()).toContain('Guía de Salem 1692')
    expect(wrapper.find('button[aria-label="Cerrar"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('switches language immediately from the settings gear without losing drafts, errors, or game state', async () => {
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })

    expect(wrapper.find('[data-testid="mute-toggle"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="rules-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="locale-option-en"]').exists()).toBe(false)

    await registerPlayer(wrapper, 'Ana', 0)
    await wrapper.get('input').setValue('DraftPlayer')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toBe('Choose an avatar.')

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await flushPromises()

    const enButton = wrapper.get('[data-testid="locale-option-en"]')
    const deButton = wrapper.get('[data-testid="locale-option-de"]')
    const esButton = wrapper.get('[data-testid="locale-option-es"]')

    expect(enButton.attributes('lang')).toBe('en')
    expect(deButton.attributes('lang')).toBe('de')
    expect(esButton.attributes('lang')).toBe('es')
    expect(enButton.attributes('aria-pressed')).toBe('true')
    expect(enButton.find('svg').exists()).toBe(true)
    expect(deButton.attributes('aria-pressed')).toBe('false')
    expect(deButton.find('svg').exists()).toBe(false)

    // Switch immediately to German (no save button)
    await deButton.trigger('click')
    await flushPromises()

    expect(deButton.attributes('aria-pressed')).toBe('true')
    expect(deButton.find('svg').exists()).toBe(true)
    expect(enButton.attributes('aria-pressed')).toBe('false')
    expect(enButton.find('svg').exists()).toBe(false)
    expect(localStorage.getItem('salem-gm:locale')).toBe('de')
    expect(document.documentElement.lang).toBe('de')
    expect(document.title).toBe('Salem 1692 · Spielleiter')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Einstellungen')
    expect(wrapper.get('[data-testid="kofi-support-button"]').text()).toBe('Ko-fi unterstützen')
    expect(wrapper.text()).toContain('Spieler anmelden')
    expect(wrapper.text()).toContain('Wähle deinen Avatar')
    expect(wrapper.text()).toContain(
      'Dein Avatar dient nur zur Anzeige. Deine Karte bestimmt deinen Charakter.'
    )
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('DraftPlayer')
    expect(wrapper.get('[role="alert"]').text()).toBe('Wähle einen Avatar.')
    expect(store.players).toHaveLength(1)
    expect(store.players[0]?.name).toBe('Ana')

    // Welcome preference remains separate in registration
    expect(wrapper.get('[data-testid="welcome-toggle"]').text()).toBe('JA')

    // Singular player count in German, English, and Spanish
    expect(wrapper.text()).toContain('1 Spieler')
    await wrapper.get('[data-testid="locale-option-en"]').trigger('click')
    expect(wrapper.text()).toContain('1 player')
    expect(wrapper.get('[data-testid="kofi-support-button"]').text()).toBe('Support on Ko-fi')
    await wrapper.get('[data-testid="locale-option-es"]').trigger('click')
    expect(wrapper.text()).toContain('1 jugador')
    expect(wrapper.get('[data-testid="kofi-support-button"]').text()).toBe('Apoyar en Ko-fi')
    wrapper.unmount()
  })

  it('persists explicit selection of the already active browser-inferred locale', async () => {
    const languagesSpy = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE'])
    localStorage.clear()
    window.history.replaceState(null, '', '/')
    initLocale()
    expect(localStorage.getItem('salem-gm:locale')).toBeNull()
    expect(window.location.pathname).toBe('/de/')

    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })

    await wrapper.get('[data-testid="settings-button"]').trigger('click')
    await flushPromises()
    const deButton = wrapper.get('[data-testid="locale-option-de"]')
    expect(deButton.attributes('aria-pressed')).toBe('true')

    await deButton.trigger('click')
    await flushPromises()
    expect(localStorage.getItem('salem-gm:locale')).toBe('de')

    wrapper.unmount()
    languagesSpy.mockRestore()
  })

  it('manages focus on keyboard entry, guide replacement, and dismissal back to the gear button', async () => {
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })

    const gear = wrapper.get<HTMLButtonElement>('[data-testid="settings-button"]')
    gear.element.focus()
    expect(document.activeElement).toBe(gear.element)

    await gear.trigger('click')
    await flushPromises()

    const settingsDialog = wrapper.get('[role="dialog"]')
    expect(settingsDialog.text()).toContain('Settings')
    expect(settingsDialog.element.contains(document.activeElement)).toBe(true)

    // Dismiss via Escape restores focus to gear
    await settingsDialog.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mute-toggle"]').exists()).toBe(false)
    expect(document.activeElement).toBe(gear.element)

    // Reopen and dismiss via backdrop restores focus to gear
    await gear.trigger('click')
    await flushPromises()
    await wrapper.get('.sal-modal__backdrop').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(gear.element)

    // Reopen and open guide: guide replaces settings (no stacked dialogs) and returns focus to gear on close
    await gear.trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="rules-button"]').trigger('click')
    await flushPromises()

    const dialogs = wrapper.findAll('[role="dialog"]')
    expect(dialogs).toHaveLength(1)
    expect(dialogs[0]?.text()).toContain('Salem 1692 Guide')
    expect(wrapper.find('[data-testid="mute-toggle"]').exists()).toBe(false)
    expect(dialogs[0]?.element.contains(document.activeElement)).toBe(true)

    await wrapper.get('[aria-label="Close"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(gear.element)

    wrapper.unmount()
  })

  it('opens the Ko-fi tip widget from Settings, closes Settings and restores focus to the gear', async () => {
    kofiWidgetMocks.openKofiTipWidget.mockClear()
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })

    const gear = wrapper.get<HTMLButtonElement>('[data-testid="settings-button"]')
    gear.element.focus()
    await gear.trigger('click')
    await flushPromises()

    const supportButton = wrapper.get('[data-testid="kofi-support-button"]')
    expect(supportButton.element.tagName).toBe('BUTTON')
    expect(supportButton.text()).toBe('Support on Ko-fi')
    await supportButton.trigger('click')
    await flushPromises()

    expect(kofiWidgetMocks.openKofiTipWidget).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mute-toggle"]').exists()).toBe(false)
    expect(document.activeElement).toBe(gear.element)

    wrapper.unmount()
  })

  it('does not auto-replay when switching locale during a phase and replays only on explicit action', async () => {
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    addFourPlayers()
    store.startGame()
    store.startDawn()

    const wrapper = mount(App, { global: { plugins: [pinia] } })
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledWith('dawn-witches')
    audioMocks.playCue.mockClear()

    // Switch locale while dawn is open: no automatic replay
    setLocale('de')
    await nextTick()
    expect(audioMocks.playCue).not.toHaveBeenCalled()
    expect(wrapper.get('[role="dialog"]').text()).toContain('Morgengrauen · Hexen')

    // Explicit replay triggers playCue again with the active cue
    const replayButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Audio wiederholen'))
    if (!replayButton) throw new Error('Missing German replay button')
    await replayButton.trigger('click')
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('dawn-witches')

    wrapper.unmount()
  })

  it('keeps keyboard focus inside blocking dialogs across dawn, night steps, reveal, and restart', async () => {
    vi.useFakeTimers()
    setLocale('en')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })

    const expectFocusTrappedInSingleDialog = async () => {
      await flushPromises()
      const dialogs = wrapper.findAll('[role="dialog"]')
      expect(dialogs).toHaveLength(1)
      const dialog = dialogs[0]
      if (!dialog) throw new Error('Expected open dialog')
      expect(dialog.element.contains(document.activeElement)).toBe(true)

      const focusables = dialog.findAll<HTMLButtonElement>('button:enabled')
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) throw new Error('Expected focusable dialog controls')

      last.element.focus()
      await last.trigger('keydown', { key: 'Tab' })
      expect(document.activeElement).toBe(first.element)

      first.element.focus()
      await first.trigger('keydown', { key: 'Tab', shiftKey: true })
      expect(document.activeElement).toBe(last.element)

      return dialog
    }

    addFourPlayers()
    store.startGame()
    await flushPromises()
    store.startDawn()

    await expectFocusTrappedInSingleDialog()
    await wrapper.get('[data-testid="dawn-complete-button"]').trigger('click')
    await flushPromises()
    expect(store.phase).toBe('day')

    const newGameButton = wrapper.get<HTMLButtonElement>('[data-testid="new-game-button"]')
    newGameButton.element.focus()
    await newGameButton.trigger('click')
    const restartDialog = await expectFocusTrappedInSingleDialog()
    await restartDialog.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(document.activeElement).toBe(newGameButton.element)

    await wrapper.get('[data-testid="start-night-button"]').trigger('click')
    await expectFocusTrappedInSingleDialog()
    expect(store.phase).toBe('night-witches')

    const target = store.players[0]
    if (!target) throw new Error('Missing player')
    await wrapper.get(`[data-testid="night-target-option-${target.id}"]`).trigger('click')
    const nextButton = wrapper.get<HTMLButtonElement>('[data-testid="night-witches-next"]')
    nextButton.element.focus()
    await nextButton.trigger('click')
    expect(store.phase).toBe('night-constable')
    await expectFocusTrappedInSingleDialog()

    await vi.advanceTimersByTimeAsync(8_000)
    expect(store.phase).toBe('night-confession')
    await expectFocusTrappedInSingleDialog()

    await wrapper.get('[data-testid="night-reveal-button"]').trigger('click')
    expect(store.phase).toBe('reveal')
    await expectFocusTrappedInSingleDialog()

    wrapper.unmount()
  })

  it('renders no player status triggers in the lobby', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    addFourPlayers()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia] } })
    await nextTick()

    expect(wrapper.findAll('.miniature-village .villager-sprite')).toHaveLength(4)
    expect(wrapper.findAll('[data-testid^="player-status-trigger-"]')).toHaveLength(0)
    expect(queryStatusPopover()).toBeNull()
    wrapper.unmount()
  })

  it('toggles player status from the day village, persists it, and keeps eliminated players out of night targets', async () => {
    const { store, wrapper } = openDay()
    const player = store.players[0]
    if (!player) throw new Error('Missing player')
    const trigger = wrapper.get<HTMLButtonElement>(
      `[data-testid="player-status-trigger-${player.id}"]`
    )
    const triggerElement = trigger.element
    const sprite = () =>
      wrapper.get(`.miniature-village [data-character-id="${player.characterId}"]`)

    triggerElement.focus()
    await trigger.trigger('click')
    await nextTick()
    expect(queryStatusPopover()).not.toBeNull()
    expect(document.activeElement).toBe(statusAction('alive'))

    statusAction('eliminated').click()
    await nextTick()

    expect(store.players[0]?.alive).toBe(false)
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as {
      players?: Array<{ id: string; alive: boolean }>
    }
    expect(persisted.players?.find((entry) => entry.id === player.id)?.alive).toBe(false)
    expect(queryStatusPopover()).toBeNull()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(triggerElement)
    expect(sprite().classes()).toContain('is-dead')
    expect(sprite().attributes('data-alive')).toBe('false')
    expect(sprite().text()).toContain('Eliminado')
    expect(sprite().attributes('aria-label')).toBe(
      `Player 1, ${MESSAGES.es.common.avatarLabel(1)} (eliminado)`
    )

    triggerElement.focus()
    await trigger.trigger('click')
    await nextTick()
    expect(
      document.querySelector('[data-testid="player-status-badge"]')?.textContent.trim()
    ).toBe('Eliminada')
    expect(document.activeElement).toBe(statusAction('alive'))

    statusAction('alive').click()
    await nextTick()
    expect(store.players[0]?.alive).toBe(true)
    expect(queryStatusPopover()).toBeNull()
    expect(document.activeElement).toBe(triggerElement)
    expect(sprite().classes()).toContain('is-alive')
    expect(sprite().attributes('data-alive')).toBe('true')
    expect(sprite().text()).not.toContain('Eliminado')
    expect(sprite().attributes('aria-label')).toBe(
      `Player 1, ${MESSAGES.es.common.avatarLabel(1)} (vivo)`
    )

    triggerElement.focus()
    await trigger.trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(statusAction('alive'))
    statusAction('alive').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    )
    expect(document.activeElement).toBe(statusAction('eliminated'))
    statusAction('eliminated').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    )
    expect(document.activeElement).toBe(statusAction('alive'))

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    )
    await nextTick()
    expect(queryStatusPopover()).toBeNull()
    expect(document.activeElement).toBe(triggerElement)

    triggerElement.focus()
    await trigger.trigger('click')
    await nextTick()
    const focusedAction = statusAction('alive')
    expect(document.activeElement).toBe(focusedAction)
    wrapper
      .get('.game-master__panel')
      .element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(document.activeElement).toBe(focusedAction)
    await nextTick()
    expect(queryStatusPopover()).toBeNull()
    expect(document.activeElement).not.toBe(triggerElement)

    triggerElement.focus()
    await trigger.trigger('click')
    await nextTick()
    statusAction('eliminated').click()
    await nextTick()
    expect(store.players[0]?.alive).toBe(false)

    await wrapper.get('[data-testid="start-night-button"]').trigger('click')
    await nextTick()
    expect(store.phase).toBe('night-witches')
    expect(wrapper.find(`[data-testid="night-target-option-${player.id}"]`).exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="night-target-option-"]')).toHaveLength(3)

    await trigger.trigger('click')
    await nextTick()
    statusAction('alive').click()
    await nextTick()
    expect(store.players[0]?.alive).toBe(true)
    const revivedTarget = wrapper.get(`[data-testid="night-target-option-${player.id}"]`)
    await revivedTarget.trigger('click')
    expect(store.nightTargetId).toBe(player.id)
    expect(
      wrapper.get(`[data-testid="night-target-option-${player.id}"]`).attributes('aria-pressed')
    ).toBe('true')
    wrapper.unmount()
  })
})
