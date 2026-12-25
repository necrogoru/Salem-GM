import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { SALEM_CHARACTERS } from '@/data/characters'
import { createGameApp, type GameApp } from '@/composables/game/createGameApp'
import { MESSAGES } from '@/locales'
import { STORAGE_KEY, useGameStore } from '@/stores/gameStore'
import type { NightTargetFate } from '@/types/game'

const audioMocks = vi.hoisted(() => ({
  playCue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  stopNarration: vi.fn<() => void>(),
  playAmbient: vi.fn<() => void>(),
  stopAmbient: vi.fn<() => void>(),
  playSfx: vi.fn<() => (() => void) | undefined>(),
  isMuted: vi.fn<() => boolean>(() => false),
  toggleMute: vi.fn<() => boolean>(() => true)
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

function seedSavedDayGame(): string {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  for (let index = 0; index < 4; index++) {
    const character = SALEM_CHARACTERS[index]
    if (!character) throw new Error('Missing character')
    store.addPlayer(`Player ${String(index + 1)}`, character.id)
  }
  store.startGame()
  store.startDawn()
  store.completeDawn()
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) throw new Error('Missing saved game')
  return saved
}

function seedSavedReveal(fate: NightTargetFate | null): string {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  for (let index = 0; index < 4; index++) {
    const character = SALEM_CHARACTERS[index]
    if (!character) throw new Error('Missing character')
    store.addPlayer(`Player ${String(index + 1)}`, character.id)
  }
  store.startGame()
  store.startDawn()
  store.completeDawn()
  store.startNight()
  const target = store.players[0]
  if (!target) throw new Error('Missing night target')
  store.selectNightTarget(target.id)
  store.advanceNightStep()
  store.advanceNightStep()
  store.advanceNightStep()
  if (fate) store.setNightTargetFate(fate)
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) throw new Error('Missing saved reveal')
  return saved
}

async function hydrateSavedGame(savedRaw: string, container: HTMLElement) {
  localStorage.setItem(STORAGE_KEY, savedRaw)
  window.history.replaceState(null, '', '/es/')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const server = createGameApp({ mode: 'server', locale: 'es' })
  const html = await renderToString(server.app)
  container.id = 'app'
  container.innerHTML = html
  document.body.append(container)
  audioMocks.playCue.mockClear()

  const client = createGameApp({ mode: 'hydrate', locale: 'es' })
  client.app.mount(container)
  await nextTick()
  await flushPromises()
  return { client, warn }
}

function clickReplay(): void {
  const button = Array.from(document.querySelectorAll('button')).find(
    (item) => item.textContent.trim() === MESSAGES.es.audio.replay
  )
  if (!button) throw new Error('Missing replay button')
  button.click()
}

describe('lobby startup', () => {
  let mountedClient: GameApp | null = null

  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState(null, '', '/')
    localStorage.clear()
  })

  afterEach(() => {
    mountedClient?.app.unmount()
    mountedClient = null
    localStorage.clear()
    window.history.replaceState(null, '', '/')
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('renders the lobby without reading storage or attaching browser listeners during SSR', async () => {
    localStorage.setItem(STORAGE_KEY, seedSavedDayGame())
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const addEventListener = vi.spyOn(document, 'addEventListener')
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    })

    try {
      const { app } = createGameApp({ mode: 'server', locale: 'es' })
      const html = await renderToString(app)

      expect(html).toContain(MESSAGES.es.lobby.registrationTitle)
      expect(html).not.toContain(MESSAGES.es.gameMaster.dayTitle)
      expect(getItem).not.toHaveBeenCalled()
      expect(addEventListener).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(document, 'fullscreenEnabled')
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    }
  })

  it('hydrates the generated lobby from the same state before restoring the saved game', async () => {
    const savedRaw = seedSavedDayGame()
    localStorage.setItem(STORAGE_KEY, savedRaw)
    window.history.replaceState(null, '', '/es/')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    const server = createGameApp({ mode: 'server', locale: 'es' })
    const html = await renderToString(server.app)
    const container = document.createElement('div')
    container.id = 'app'
    container.innerHTML = html
    document.body.append(container)
    setItem.mockClear()

    const client = createGameApp({ mode: 'hydrate', locale: 'es' })
    client.app.mount(container)
    const store = useGameStore(client.pinia)

    expect(store.phase).toBe('day')
    expect(store.players).toHaveLength(4)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(savedRaw)
    expect(setItem).not.toHaveBeenCalled()
    await nextTick()
    await flushPromises()
    expect(container.textContent).toContain(MESSAGES.es.gameMaster.dayTitle)
    expect(warn.mock.calls.flat().join(' ')).not.toMatch(/hydration/i)

    client.app.unmount()
  })

  it('hydrates a saved reveal with saved fate silently and replays reveal-night on demand', async () => {
    const container = document.createElement('div')
    const { client } = await hydrateSavedGame(seedSavedReveal('saved'), container)
    mountedClient = client
    const store = useGameStore(client.pinia)

    expect(store.phase).toBe('reveal')
    expect(store.nightTargetFate).toBe('saved')
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    clickReplay()
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')
  })

  it('hydrates a saved reveal with died fate silently and replays reveal-witch-history on demand', async () => {
    const container = document.createElement('div')
    const { client } = await hydrateSavedGame(seedSavedReveal('died'), container)
    mountedClient = client
    const store = useGameStore(client.pinia)

    expect(store.phase).toBe('reveal')
    expect(store.nightTargetFate).toBe('died')
    expect(audioMocks.playCue).not.toHaveBeenCalled()

    clickReplay()
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-witch-history')
  })

  it('hydrates an unresolved saved reveal eagerly and replays reveal-night on demand', async () => {
    const container = document.createElement('div')
    const { client } = await hydrateSavedGame(seedSavedReveal(null), container)
    mountedClient = client
    const store = useGameStore(client.pinia)

    expect(store.phase).toBe('reveal')
    expect(store.nightTargetFate).toBeNull()
    expect(audioMocks.playCue).toHaveBeenCalledExactlyOnceWith('reveal-night')

    clickReplay()
    await nextTick()
    expect(audioMocks.playCue).toHaveBeenCalledTimes(2)
    expect(audioMocks.playCue).toHaveBeenLastCalledWith('reveal-night')
  })
})
