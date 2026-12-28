import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { toRaw } from 'vue'
import { SALEM_CHARACTERS } from '@/data/characters'
import { STORAGE_KEY, createGamePinia, useGameStore } from '@/stores/gameStore'
import type { CharacterId } from '@/types/game'

function charIdAt(index: number) {
  const character = SALEM_CHARACTERS[index]
  if (!character) throw new Error(`Missing character at index ${String(index)}`)
  return character.id
}

function registerPlayers(count: number): string[] {
  const store = useGameStore()
  const ids: string[] = []
  for (let i = 0; i < count; i++) {
    const result = store.addPlayer(`Player ${String(i + 1)}`, charIdAt(i))
    expect(result.ok).toBe(true)
    const created = store.players[store.players.length - 1]
    if (!created) throw new Error('Expected created player')
    ids.push(created.id)
  }
  return ids
}

function setupDawnGame(count = 4) {
  const store = useGameStore()
  registerPlayers(count)
  expect(store.startGame().ok).toBe(true)
  expect(store.startDawn().ok).toBe(true)
  return store
}

function setupRevealGame() {
  const store = setupDawnGame()
  expect(store.completeDawn().ok).toBe(true)
  expect(store.startNight().ok).toBe(true)
  const target = store.players[1]
  if (!target) throw new Error('Expected second player')
  expect(store.selectNightTarget(target.id).ok).toBe(true)
  expect(store.advanceNightStep().ok).toBe(true)
  expect(store.advanceNightStep().ok).toBe(true)
  expect(store.advanceNightStep().ok).toBe(true)
  expect(store.phase).toBe('reveal')
  return { store, target }
}

function storedPlayers() {
  return [0, 1, 2, 3].map((index) => ({
    id: `p-${String(index)}`,
    name: `Player ${String(index + 1)}`,
    characterId: charIdAt(index)
  }))
}

describe('SALEM_CHARACTERS', () => {
  it('defines all 12 unique Salem 1692 characters', () => {
    expect(SALEM_CHARACTERS).toHaveLength(12)
    const ids = new Set(SALEM_CHARACTERS.map((c) => c.id))
    expect(ids.size).toBe(12)
  })
})

describe('useGameStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('lobby and player registration', () => {
    it('starts in lobby phase with no players', () => {
      const store = useGameStore()
      expect(store.phase).toBe('lobby')
      expect(store.players).toEqual([])
      expect(store.nightNumber).toBe(0)
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetPlayer).toBeNull()
      expect(store.nightTargetFate).toBeNull()
      expect(store.canStartGame).toBe(false)
    })

    it('rejects empty player names and duplicate characters', () => {
      const store = useGameStore()
      const charA = charIdAt(0)

      expect(store.addPlayer('   ', charA).ok).toBe(false)
      expect(store.addPlayer('Alice', charA).ok).toBe(true)
      expect(store.addPlayer('Bob', charA).ok).toBe(false)
      expect(store.players).toHaveLength(1)
    })

    it('stores only id, name, characterId, and alive on players', () => {
      const store = useGameStore()
      const charA = charIdAt(0)
      expect(store.addPlayer('Alice', charA).ok).toBe(true)

      const alice = store.players[0]
      expect(alice).toBeDefined()
      expect(new Set(Object.keys(alice ?? {}))).toEqual(
        new Set(['characterId', 'id', 'name', 'alive'])
      )
      expect(alice?.alive).toBe(true)
    })

    it('enforces 4 to 12 players to start the game', () => {
      const store = useGameStore()
      registerPlayers(3)
      expect(store.canStartGame).toBe(false)
      expect(store.startGame().ok).toBe(false)

      expect(store.addPlayer('Player 4', charIdAt(3)).ok).toBe(true)
      expect(store.canStartGame).toBe(true)
      expect(store.startGame().ok).toBe(true)
      expect(store.phase).toBe('gathering')
      expect(store.startDawn().ok).toBe(true)
      expect(store.phase).toBe('dawn')
    })

    it('prevents adding more than 12 players', () => {
      const store = useGameStore()
      registerPlayers(12)
      expect(store.players).toHaveLength(12)
      expect(store.addPlayer('Extra', charIdAt(0)).ok).toBe(false)
    })

    it('allows removing a player in lobby and frees their character', () => {
      const store = useGameStore()
      const charA = charIdAt(0)
      store.addPlayer('Alice', charA)
      const alice = store.players[0]
      if (!alice) throw new Error('Expected Alice')

      store.removePlayer(alice.id)
      expect(store.players).toHaveLength(0)
      expect(store.availableCharacters.some((c) => c.id === charA)).toBe(true)
    })
  })

  describe('town crier phase transitions', () => {
    it('completes single-step dawn into day and rejects invalid calls', () => {
      const store = useGameStore()
      expect(store.completeDawn().ok).toBe(false)

      setupDawnGame()
      expect(store.phase).toBe('dawn')
      expect(store.completeDawn().ok).toBe(true)
      expect(store.phase).toBe('day')
    })

    it('steps through night-witches -> night-constable -> night-confession -> reveal -> day', () => {
      const store = setupDawnGame()
      expect(store.completeDawn().ok).toBe(true)

      expect(store.advanceNightStep().ok).toBe(false)
      expect(store.proceedToDay().ok).toBe(false)

      expect(store.startNight().ok).toBe(true)
      expect(store.nightNumber).toBe(1)
      expect(store.phase).toBe('night-witches')
      expect(store.nightTargetId).toBeNull()

      const blocked = store.advanceNightStep()
      expect(blocked.ok).toBe(false)
      expect(blocked.error).toBe('selectWitchTargetBeforeContinue')
      expect(store.phase).toBe('night-witches')

      const target = store.players[1]
      if (!target) throw new Error('Expected second player')
      expect(store.selectNightTarget(target.id).ok).toBe(true)
      expect(store.nightTargetId).toBe(target.id)
      expect(store.nightTargetPlayer).toEqual(target)

      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.phase).toBe('night-constable')
      expect(store.nightTargetId).toBe(target.id)

      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.phase).toBe('night-confession')

      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.phase).toBe('reveal')
      expect(store.nightTargetPlayer).toEqual(target)

      expect(store.advanceNightStep().ok).toBe(false)
      expect(store.setNightTargetFate('saved').ok).toBe(true)
      expect(store.proceedToDay().ok).toBe(true)
      expect(store.phase).toBe('day')
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetFate).toBeNull()
      expect(store.nightTargetPlayer).toBeNull()

      expect(store.startNight().ok).toBe(true)
      expect(store.nightNumber).toBe(2)
      expect(store.phase).toBe('night-witches')
      expect(store.nightTargetId).toBeNull()
    })

    it('rejects selectNightTarget outside night-witches or for unknown players', () => {
      const store = setupDawnGame()
      const target = store.players[0]
      if (!target) throw new Error('Expected first player')

      expect(store.selectNightTarget(target.id).ok).toBe(false)

      expect(store.completeDawn().ok).toBe(true)
      expect(store.selectNightTarget(target.id).ok).toBe(false)

      expect(store.startNight().ok).toBe(true)
      expect(store.selectNightTarget('non-existent-id').ok).toBe(false)
      expect(store.nightTargetId).toBeNull()
    })
  })

  describe('night target fate', () => {
    it('gates proceedToDay until the victim fate is marked', () => {
      const { store, target } = setupRevealGame()
      expect(store.nightTargetFate).toBeNull()

      const blocked = store.proceedToDay()
      expect(blocked.ok).toBe(false)
      expect(blocked.error).toBe('markVictimFateBeforeContinue')
      expect(store.phase).toBe('reveal')
      expect(store.nightTargetId).toBe(target.id)

      expect(store.setNightTargetFate('saved').ok).toBe(true)
      expect(store.proceedToDay().ok).toBe(true)
      expect(store.phase).toBe('day')
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetFate).toBeNull()
    })

    it('marks and changes the fate, updating the victim alive state', () => {
      const { store, target } = setupRevealGame()
      expect(target.alive).toBe(true)

      expect(store.setNightTargetFate('died').ok).toBe(true)
      expect(store.nightTargetFate).toBe('died')
      expect(target.alive).toBe(false)

      expect(store.setNightTargetFate('saved').ok).toBe(true)
      expect(store.nightTargetFate).toBe('saved')
      expect(target.alive).toBe(true)
    })

    it('rejects fate marking outside reveal or without a victim', () => {
      const store = setupDawnGame()
      expect(store.setNightTargetFate('saved').ok).toBe(false)

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phase: 'reveal',
          players: store.players.map((player) => ({ ...player })),
          nightNumber: 1,
          nightTargetId: null
        })
      )
      setActivePinia(createPinia())
      const noVictim = useGameStore()
      expect(noVictim.phase).toBe('reveal')
      expect(noVictim.nightTargetPlayer).toBeNull()
      expect(noVictim.setNightTargetFate('saved').ok).toBe(false)
      expect(noVictim.proceedToDay().ok).toBe(true)
      expect(noVictim.phase).toBe('day')
    })

    it('excludes dead players from alivePlayers and night targeting', () => {
      const { store, target } = setupRevealGame()
      expect(store.alivePlayers).toHaveLength(4)

      expect(store.setNightTargetFate('died').ok).toBe(true)
      expect(store.proceedToDay().ok).toBe(true)
      expect(store.alivePlayers).toHaveLength(3)
      expect(store.alivePlayers.some((player) => player.id === target.id)).toBe(false)

      expect(store.startNight().ok).toBe(true)
      expect(store.selectNightTarget(target.id).ok).toBe(false)
      expect(store.nightTargetId).toBeNull()

      const survivor = store.alivePlayers[0]
      if (!survivor) throw new Error('Expected an alive player')
      expect(store.selectNightTarget(survivor.id).ok).toBe(true)
    })

    it('clears fate on startNight and resetGame', () => {
      const { store } = setupRevealGame()
      expect(store.setNightTargetFate('died').ok).toBe(true)
      store.resetGame()
      expect(store.nightTargetFate).toBeNull()

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phase: 'day',
          players: storedPlayers(),
          nightNumber: 1,
          nightTargetId: null,
          nightTargetFate: 'died'
        })
      )
      setActivePinia(createPinia())
      const restored = useGameStore()
      expect(restored.nightTargetFate).toBe('died')
      expect(restored.startNight().ok).toBe(true)
      expect(restored.nightTargetFate).toBeNull()
    })
  })

  describe('player status action', () => {
    it('rejects status changes in the lobby and for unknown players', () => {
      const store = useGameStore()
      const ids = registerPlayers(4)
      const id = ids[0]
      if (!id) throw new Error('Expected player id')

      const inLobby = store.setPlayerAlive(id, false)
      expect(inLobby.ok).toBe(false)
      expect(inLobby.error).toBe('statusOnlyAfterLobby')
      const unknownInLobby = store.setPlayerAlive('missing', false)
      expect(unknownInLobby.ok).toBe(false)
      expect(unknownInLobby.error).toBe('statusOnlyAfterLobby')
      expect(store.players.every((player) => player.alive)).toBe(true)

      expect(store.startGame().ok).toBe(true)
      const unknown = store.setPlayerAlive('missing', false)
      expect(unknown.ok).toBe(false)
      expect(unknown.error).toBe('playerNotFound')
    })

    it('toggles a player between alive and eliminated in both directions', () => {
      const store = setupDawnGame()
      const player = store.players[0]
      if (!player) throw new Error('Expected player')

      expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      expect(player.alive).toBe(false)
      expect(store.alivePlayers.some((entry) => entry.id === player.id)).toBe(false)

      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      expect(setItem).not.toHaveBeenCalled()
      expect(player.alive).toBe(false)

      expect(store.setPlayerAlive(player.id, true).ok).toBe(true)
      expect(player.alive).toBe(true)
      expect(store.alivePlayers.some((entry) => entry.id === player.id)).toBe(true)
    })

    it.each([
      'gathering',
      'dawn',
      'day',
      'night-witches',
      'night-constable',
      'night-confession',
      'reveal',
      'victory-villagers',
      'victory-witches'
    ] as const)('changes a player status during %s', (phase) => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phase,
          players: storedPlayers().map((player) => ({ ...player, alive: true })),
          nightNumber: 1,
          nightTargetId: null,
          nightTargetFate: null
        })
      )
      setActivePinia(createPinia())
      const store = useGameStore()
      const player = store.players[0]
      if (!player) throw new Error('Expected player')

      expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      expect(player.alive).toBe(false)
    })

    it('persists status changes across store re-instantiation', () => {
      const store = setupDawnGame()
      expect(store.completeDawn().ok).toBe(true)
      const player = store.players[0]
      if (!player) throw new Error('Expected player')

      expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      setActivePinia(createPinia())
      const restoredDead = useGameStore()
      expect(restoredDead.phase).toBe('day')
      expect(restoredDead.players.find((entry) => entry.id === player.id)?.alive).toBe(false)
      expect(restoredDead.alivePlayers).toHaveLength(3)

      expect(restoredDead.setPlayerAlive(player.id, true).ok).toBe(true)
      setActivePinia(createPinia())
      const restoredAlive = useGameStore()
      expect(restoredAlive.players.find((entry) => entry.id === player.id)?.alive).toBe(true)
      expect(restoredAlive.alivePlayers).toHaveLength(4)
    })

    it('syncs reveal fate when the night target changes status', () => {
      const { store, target } = setupRevealGame()
      const other = store.players[0]
      if (!other) throw new Error('Expected player')

      expect(store.setPlayerAlive(target.id, true).ok).toBe(true)
      expect(store.nightTargetFate).toBeNull()

      expect(store.setPlayerAlive(target.id, false).ok).toBe(true)
      expect(store.nightTargetFate).toBe('died')
      expect(target.alive).toBe(false)

      expect(store.setPlayerAlive(target.id, true).ok).toBe(true)
      expect(store.nightTargetFate).toBe('saved')
      expect(target.alive).toBe(true)

      expect(store.setPlayerAlive(other.id, false).ok).toBe(true)
      expect(store.nightTargetFate).toBe('saved')
      expect(store.nightTargetId).toBe(target.id)
    })

    it('clears the witch target when marked dead during night-witches', () => {
      const store = setupDawnGame()
      expect(store.completeDawn().ok).toBe(true)
      expect(store.startNight().ok).toBe(true)
      const target = store.players[1]
      const other = store.players[0]
      if (!target || !other) throw new Error('Expected players')

      expect(store.selectNightTarget(target.id).ok).toBe(true)
      expect(store.setPlayerAlive(other.id, false).ok).toBe(true)
      expect(store.nightTargetId).toBe(target.id)

      expect(store.setPlayerAlive(target.id, false).ok).toBe(true)
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetPlayer).toBeNull()

      const blocked = store.advanceNightStep()
      expect(blocked.ok).toBe(false)
      expect(blocked.error).toBe('selectWitchTargetBeforeContinue')

      expect(store.setPlayerAlive(target.id, true).ok).toBe(true)
      expect(store.nightTargetId).toBeNull()
    })

    it('leaves target and fate unchanged during other night phases', () => {
      const store = setupDawnGame()
      expect(store.completeDawn().ok).toBe(true)
      expect(store.startNight().ok).toBe(true)
      const target = store.players[1]
      if (!target) throw new Error('Expected target')
      expect(store.selectNightTarget(target.id).ok).toBe(true)
      expect(store.advanceNightStep().ok).toBe(true)

      expect(store.phase).toBe('night-constable')
      expect(store.setPlayerAlive(target.id, false).ok).toBe(true)
      expect(store.nightTargetId).toBe(target.id)
      expect(store.nightTargetFate).toBeNull()

      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.phase).toBe('night-confession')
      expect(store.setPlayerAlive(target.id, true).ok).toBe(true)
      expect(store.nightTargetId).toBe(target.id)
      expect(store.nightTargetFate).toBeNull()
    })

    it('keeps eliminated players out of night targeting until revived', () => {
      const store = setupDawnGame()
      expect(store.completeDawn().ok).toBe(true)
      const player = store.players[0]
      if (!player) throw new Error('Expected player')

      expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      expect(store.startNight().ok).toBe(true)
      const rejected = store.selectNightTarget(player.id)
      expect(rejected.ok).toBe(false)
      expect(rejected.error).toBe('cannotTargetEliminated')
      expect(store.nightTargetId).toBeNull()

      expect(store.setPlayerAlive(player.id, true).ok).toBe(true)
      expect(store.selectNightTarget(player.id).ok).toBe(true)
      expect(store.nightTargetId).toBe(player.id)
    })

    it('revives every player and re-locks status changes on restart', () => {
      const store = setupDawnGame()
      for (const player of store.players) {
        expect(store.setPlayerAlive(player.id, false).ok).toBe(true)
      }
      expect(store.alivePlayers).toHaveLength(0)

      store.restartWithPlayers()
      expect(store.phase).toBe('lobby')
      expect(store.players.every((player) => player.alive)).toBe(true)

      setActivePinia(createPinia())
      const restored = useGameStore()
      expect(restored.phase).toBe('lobby')
      expect(restored.players.every((player) => player.alive)).toBe(true)
      const first = restored.players[0]
      if (!first) throw new Error('Expected player')
      const rejected = restored.setPlayerAlive(first.id, false)
      expect(rejected.ok).toBe(false)
      expect(rejected.error).toBe('statusOnlyAfterLobby')
    })
  })

  describe('removal of board-state tracking', () => {
    it('does not expose secret role or table resolution state or actions', () => {
      const store = useGameStore()
      const removedKeys = [
        'blackCatHolderId',
        'lastResolution',
        'winner',
        'dawnStep',
        'hasAliveConstable',
        'isWitch',
        'isConstable',
        'confirmDawnWitches',
        'confirmDawnConstable',
        'confirmWitchTarget',
        'confirmConstableProtection',
        'revealNightOutcome',
        'eliminatePlayer',
        'reassignConstable'
      ]

      for (const key of removedKeys) {
        expect(key in store).toBe(false)
      }
    })
  })

  describe('localStorage persistence', () => {
    it('restarts with the existing roster and persists the reset round', () => {
      const store = setupDawnGame()
      store.completeDawn()
      store.startNight()
      const target = store.players[0]
      if (!target) throw new Error('Expected night target')
      expect(store.selectNightTarget(target.id).ok).toBe(true)
      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.advanceNightStep().ok).toBe(true)
      expect(store.setNightTargetFate('died').ok).toBe(true)
      const roster = store.players.map((player) => ({ ...player }))

      store.restartWithPlayers()

      expect(store.phase).toBe('lobby')
      expect(store.nightNumber).toBe(0)
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetFate).toBeNull()
      const restartedRoster = roster.map((player) => ({ ...player, alive: true }))
      expect(store.players).toEqual(restartedRoster)
      setActivePinia(createPinia())
      expect(useGameStore().players).toEqual(restartedRoster)
      expect(useGameStore().nightNumber).toBe(0)
      expect(useGameStore().nightTargetId).toBeNull()
      expect(useGameStore().nightTargetFate).toBeNull()
      expect(useGameStore().phase).toBe('lobby')
    })

    it('validates character changes while preserving player identity', () => {
      const store = useGameStore()
      const [id] = registerPlayers(4)
      if (!id) throw new Error('Expected player')
      const player = store.players[0]
      if (!player) throw new Error('Expected player')
      const original = { ...player }

      expect(store.updatePlayerCharacter(id, charIdAt(0)).ok).toBe(true)
      expect(store.updatePlayerCharacter(id, charIdAt(1)).ok).toBe(false)
      expect(store.updatePlayerCharacter('missing', charIdAt(4)).ok).toBe(false)
      expect(store.updatePlayerCharacter(id, 'invalid' as CharacterId).ok).toBe(false)
      expect(store.updatePlayerCharacter(id, charIdAt(4)).ok).toBe(true)
      expect(store.players[0]).toEqual({ ...original, characterId: charIdAt(4) })
      expect(store.startGame().ok).toBe(true)
      expect(store.updatePlayerCharacter(id, charIdAt(5)).ok).toBe(false)
    })

    it('persists Crier state under v2 key and restores it on store re-instantiation', () => {
      expect(STORAGE_KEY).toBe('salem-gm:state:v2')
      const store = setupDawnGame()
      store.completeDawn()
      store.startNight()
      const target = store.players[0]
      if (!target) throw new Error('Expected first player')
      expect(store.selectNightTarget(target.id).ok).toBe(true)
      store.advanceNightStep()
      store.advanceNightStep()

      expect(store.phase).toBe('night-confession')
      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

      setActivePinia(createPinia())
      const restored = useGameStore()

      expect(restored.phase).toBe('night-confession')
      expect(restored.nightNumber).toBe(1)
      expect(restored.players).toHaveLength(4)
      expect(restored.nightTargetId).toBe(target.id)
      expect(restored.nightTargetPlayer).toEqual(target)

      expect(restored.advanceNightStep().ok).toBe(true)
      expect(restored.phase).toBe('reveal')
      expect(restored.nightTargetPlayer).toEqual(target)
    })

    it('falls back safely when localStorage contains corrupt JSON, invalid shape, or legacy phases', () => {
      localStorage.setItem(STORAGE_KEY, '{corrupt json')
      setActivePinia(createPinia())
      const fromCorrupt = useGameStore()
      expect(fromCorrupt.phase).toBe('lobby')
      expect(fromCorrupt.players).toEqual([])

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ phase: 'unknown-phase', players: 'not-an-array' })
      )
      setActivePinia(createPinia())
      const fromInvalid = useGameStore()
      expect(fromInvalid.phase).toBe('lobby')
      expect(fromInvalid.players).toEqual([])

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ phase: 'ended', players: [], nightNumber: 1 })
      )
      setActivePinia(createPinia())
      const fromLegacyPhase = useGameStore()
      expect(fromLegacyPhase.phase).toBe('lobby')
    })

    it('restores nightTargetFate and player alive on re-instantiation', () => {
      const { store, target } = setupRevealGame()
      expect(store.setNightTargetFate('died').ok).toBe(true)

      setActivePinia(createPinia())
      const restored = useGameStore()
      expect(restored.phase).toBe('reveal')
      expect(restored.nightTargetId).toBe(target.id)
      expect(restored.nightTargetFate).toBe('died')
      expect(restored.nightTargetPlayer?.alive).toBe(false)
      expect(restored.alivePlayers).toHaveLength(3)
    })

    it('defaults missing alive to true and missing fate to null on hydration', () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ phase: 'day', players: storedPlayers(), nightNumber: 1 })
      )
      setActivePinia(createPinia())
      const store = useGameStore()
      expect(store.players).toHaveLength(4)
      expect(store.players.every((player) => player.alive)).toBe(true)
      expect(store.alivePlayers).toHaveLength(4)
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetFate).toBeNull()
    })

    it('rejects stored state when alive or nightTargetFate is invalid', () => {
      const players = storedPlayers()
      const first = players[0]
      if (!first) throw new Error('Expected first player')

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phase: 'reveal',
          players: [{ ...first, alive: 'yes' }, ...players.slice(1)],
          nightNumber: 1,
          nightTargetId: first.id,
          nightTargetFate: 'saved'
        })
      )
      setActivePinia(createPinia())
      const fromBadAlive = useGameStore()
      expect(fromBadAlive.phase).toBe('lobby')
      expect(fromBadAlive.players).toEqual([])

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phase: 'reveal',
          players: storedPlayers(),
          nightNumber: 1,
          nightTargetId: first.id,
          nightTargetFate: 'murdered'
        })
      )
      setActivePinia(createPinia())
      const fromBadFate = useGameStore()
      expect(fromBadFate.phase).toBe('lobby')
      expect(fromBadFate.players).toEqual([])
    })

    it('handles throwing localStorage access in privacy mode without crashing', () => {
      const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Blocked', 'SecurityError')
        }
      })

      try {
        setActivePinia(createPinia())
        const store = useGameStore()
        expect(store.phase).toBe('lobby')
        expect(store.addPlayer('Ana', charIdAt(0)).ok).toBe(true)
        store.resetGame()
        expect(store.players).toEqual([])
      } finally {
        if (descriptor) Object.defineProperty(window, 'localStorage', descriptor)
      }
    })

    it('clears persisted state on resetGame', () => {
      const store = setupDawnGame()
      store.completeDawn()
      store.startNight()
      const target = store.players[0]
      if (!target) throw new Error('Expected first player')
      expect(store.selectNightTarget(target.id).ok).toBe(true)
      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

      store.resetGame()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      expect(store.nightTargetId).toBeNull()
      expect(store.nightTargetPlayer).toBeNull()

      setActivePinia(createPinia())
      const fresh = useGameStore()
      expect(fresh.phase).toBe('lobby')
      expect(fresh.players).toEqual([])
      expect(fresh.nightNumber).toBe(0)
      expect(fresh.nightTargetId).toBeNull()
    })

    it('defers restoration, keeps the saved game, and enables persistence only once', () => {
      const seeded = setupDawnGame()
      seeded.completeDawn()
      const savedRaw = localStorage.getItem(STORAGE_KEY)
      expect(savedRaw).not.toBeNull()

      const getItem = vi.spyOn(Storage.prototype, 'getItem')
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const pinia = createGamePinia({ deferRestore: true })
      setActivePinia(pinia)
      const store = useGameStore(pinia)

      expect(store.phase).toBe('lobby')
      expect(store.players).toEqual([])
      expect(getItem).not.toHaveBeenCalled()
      expect(setItem).not.toHaveBeenCalled()

      expect(store.restore()).toBe(true)
      expect(store.phase).toBe('day')
      expect(store.players).toHaveLength(4)
      expect(localStorage.getItem(STORAGE_KEY)).toBe(savedRaw)
      expect(setItem).not.toHaveBeenCalled()

      expect(store.restore()).toBe(false)
      expect(store.phase).toBe('day')

      expect(store.startNight().ok).toBe(true)
      expect(setItem).toHaveBeenCalled()
    })

    it('restores invalid saves safely and still enables persistence after restore', () => {
      localStorage.setItem(STORAGE_KEY, '{broken')
      const pinia = createGamePinia({ deferRestore: true })
      setActivePinia(pinia)
      const deferred = useGameStore(pinia)
      const setItem = vi.spyOn(Storage.prototype, 'setItem')

      expect(deferred.phase).toBe('lobby')
      expect(deferred.restore()).toBe(false)
      expect(deferred.phase).toBe('lobby')
      expect(deferred.players).toEqual([])
      expect(setItem).not.toHaveBeenCalled()
      expect(deferred.addPlayer('Ana', charIdAt(0)).ok).toBe(true)
      expect(setItem).toHaveBeenCalled()
    })
  })
})

describe('declareVictory', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  function setupDayGame() {
    const store = setupDawnGame()
    expect(store.completeDawn().ok).toBe(true)
    return store
  }

  it.each(['victory-villagers', 'victory-witches'] as const)(
    'ends the game from day as %s, persists it and blocks further play',
    (outcome) => {
      const store = setupDayGame()
      const roster = structuredClone(toRaw(store.players))

      expect(store.declareVictory(outcome).ok).toBe(true)
      expect(store.startNight().ok).toBe(false)
      expect(store.declareVictory(outcome).ok).toBe(false)

      setActivePinia(createPinia())
      const restored = useGameStore()
      expect(restored.phase).toBe(outcome)
      expect(restored.players).toEqual(roster)

      restored.restartWithPlayers()
      expect(restored.phase).toBe('lobby')
      expect(restored.players).toHaveLength(roster.length)
    }
  )

  it('only allows a declaration during the day', () => {
    const store = setupDawnGame()
    const result = store.declareVictory('victory-witches')

    expect(result.ok).toBe(false)
    expect(result.error).toBeTruthy()
    expect(store.phase).toBe('dawn')
  })

  it('rejects a stored state with an unknown phase', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ phase: 'victory', players: storedPlayers(), nightNumber: 1 })
    )

    expect(useGameStore().phase).toBe('lobby')
  })
})
