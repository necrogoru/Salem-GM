import { computed, ref, watch } from 'vue'
import { createPinia, defineStore, getActivePinia, type Pinia } from 'pinia'
import { SALEM_CHARACTERS } from '@/data/characters'
import type {
  ActionResult,
  CharacterId,
  GamePhase,
  NightTargetFate,
  Player,
  VictoryPhase
} from '@/types/game'

export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 12
export const STORAGE_KEY = 'salem-gm:state:v2'

const deferredRestorePinias = new WeakSet<Pinia>()

export function createGamePinia(options: { deferRestore?: boolean } = {}): Pinia {
  const pinia = createPinia()
  if (options.deferRestore) deferredRestorePinias.add(pinia)
  return pinia
}

interface PersistedGameState {
  phase: GamePhase
  players: Player[]
  nightNumber: number
  nightTargetId: string | null
  nightTargetFate: NightTargetFate | null
}

const VALID_PHASES: readonly GamePhase[] = [
  'lobby',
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

const NEXT_NIGHT_PHASE: Partial<Record<GamePhase, GamePhase>> = {
  'night-witches': 'night-constable',
  'night-constable': 'night-confession',
  'night-confession': 'reveal'
}

const VALID_CHARACTER_IDS = new Set<string>(SALEM_CHARACTERS.map((character) => character.id))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Stored states from before the fate feature have no alive field
type PersistedPlayer = Omit<Player, 'alive'> & { alive?: boolean }

function isPlayer(value: unknown): value is PersistedPlayer {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.characterId === 'string' &&
    VALID_CHARACTER_IDS.has(value.characterId) &&
    (value.alive === undefined || typeof value.alive === 'boolean')
  )
}

function parsePersistedState(raw: string): PersistedGameState | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null

    if (typeof parsed.phase !== 'string' || !VALID_PHASES.includes(parsed.phase as GamePhase)) {
      return null
    }
    if (!Array.isArray(parsed.players) || !parsed.players.every(isPlayer)) return null
    if (
      typeof parsed.nightNumber !== 'number' ||
      !Number.isInteger(parsed.nightNumber) ||
      parsed.nightNumber < 0
    ) {
      return null
    }
    if (
      parsed.nightTargetId !== undefined &&
      parsed.nightTargetId !== null &&
      typeof parsed.nightTargetId !== 'string'
    ) {
      return null
    }
    if (
      parsed.nightTargetFate !== undefined &&
      parsed.nightTargetFate !== null &&
      parsed.nightTargetFate !== 'saved' &&
      parsed.nightTargetFate !== 'died'
    ) {
      return null
    }

    return {
      phase: parsed.phase as GamePhase,
      players: parsed.players.map((player) => ({ ...player, alive: player.alive ?? true })),
      nightNumber: parsed.nightNumber,
      nightTargetId: typeof parsed.nightTargetId === 'string' ? parsed.nightTargetId : null,
      nightTargetFate: (parsed.nightTargetFate ?? null)
    }
  } catch {
    return null
  }
}

function loadPersistedState(): PersistedGameState | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parsePersistedState(raw) : null
  } catch {
    return null
  }
}

function savePersistedState(state: PersistedGameState): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function clearPersistedState(): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}

export const useGameStore = defineStore('gameStore', () => {
  const phase = ref<GamePhase>('lobby')
  const players = ref<Player[]>([])
  const nightNumber = ref(0)
  const nightTargetId = ref<string | null>(null)
  const nightTargetFate = ref<NightTargetFate | null>(null)

  let restored = false
  let persistenceEnabled = false
  let suppressPersistence = false

  function snapshot(): PersistedGameState {
    return {
      phase: phase.value,
      players: players.value,
      nightNumber: nightNumber.value,
      nightTargetId: nightTargetId.value,
      nightTargetFate: nightTargetFate.value
    }
  }

  function restore(): boolean {
    if (restored) return false
    restored = true
    const initial = loadPersistedState()
    if (initial) {
      phase.value = initial.phase
      players.value = initial.players
      nightNumber.value = initial.nightNumber
      nightTargetId.value = initial.nightTargetId
      nightTargetFate.value = initial.nightTargetFate
    }
    persistenceEnabled = true
    return initial !== null
  }

  watch(
    [phase, players, nightNumber, nightTargetId, nightTargetFate],
    () => {
      if (!persistenceEnabled || suppressPersistence) return
      savePersistedState(snapshot())
    },
    { deep: true, flush: 'sync' }
  )

  const activePinia = getActivePinia()
  if (!activePinia || !deferredRestorePinias.has(activePinia)) {
    restore()
  }

  const availableCharacters = computed(() => {
    const takenIds = new Set(players.value.map((player) => player.characterId))
    return SALEM_CHARACTERS.filter((character) => !takenIds.has(character.id))
  })

  const canStartGame = computed(
    () =>
      phase.value === 'lobby' &&
      players.value.length >= MIN_PLAYERS &&
      players.value.length <= MAX_PLAYERS
  )

  const nightTargetPlayer = computed<Player | null>(() => {
    if (!nightTargetId.value) return null
    return players.value.find((player) => player.id === nightTargetId.value) ?? null
  })

  const alivePlayers = computed(() => players.value.filter((player) => player.alive))

  function addPlayer(name: string, characterId: CharacterId): ActionResult {
    if (phase.value !== 'lobby') {
      return { ok: false, error: 'lobbyOnlyRegister' }
    }

    const trimmedName = name.trim()
    if (!trimmedName) {
      return { ok: false, error: 'missingPlayerName' }
    }

    if (players.value.length >= MAX_PLAYERS) {
      return { ok: false, error: 'maxPlayersReached' }
    }

    const characterExists = SALEM_CHARACTERS.some((character) => character.id === characterId)
    if (!characterExists) {
      return { ok: false, error: 'invalidCharacter' }
    }

    const isTaken = players.value.some((player) => player.characterId === characterId)
    if (isTaken) {
      return { ok: false, error: 'characterAlreadyTaken' }
    }

    players.value.push({
      id: crypto.randomUUID(),
      name: trimmedName,
      characterId,
      alive: true
    })

    return { ok: true }
  }

  function removePlayer(playerId: string): void {
    if (phase.value !== 'lobby') return
    players.value = players.value.filter((player) => player.id !== playerId)
  }

  function updatePlayerCharacter(playerId: string, characterId: CharacterId): ActionResult {
    if (phase.value !== 'lobby') {
      return { ok: false, error: 'lobbyOnlyChangeCharacter' }
    }
    const player = players.value.find((entry) => entry.id === playerId)
    if (!player || !VALID_CHARACTER_IDS.has(characterId)) {
      return { ok: false, error: 'invalidPlayerOrCharacter' }
    }
    if (players.value.some((entry) => entry.id !== playerId && entry.characterId === characterId)) {
      return { ok: false, error: 'characterAlreadyTaken' }
    }
    player.characterId = characterId
    return { ok: true }
  }

  function setPlayerAlive(playerId: string, alive: boolean): ActionResult {
    if (phase.value === 'lobby') {
      return { ok: false, error: 'statusOnlyAfterLobby' }
    }

    const player = players.value.find((entry) => entry.id === playerId)
    if (!player) {
      return { ok: false, error: 'playerNotFound' }
    }

    if (player.alive === alive) {
      return { ok: true }
    }

    player.alive = alive

    if (player.id === nightTargetId.value) {
      if (phase.value === 'reveal') {
        nightTargetFate.value = alive ? 'saved' : 'died'
      } else if (phase.value === 'night-witches' && !alive) {
        nightTargetId.value = null
      }
    }

    return { ok: true }
  }

  function startGame(): ActionResult {
    if (!canStartGame.value) {
      return {
        ok: false,
        error: 'playerCountOutOfRange'
      }
    }

    nightNumber.value = 0
    nightTargetId.value = null
    nightTargetFate.value = null
    phase.value = 'gathering'

    return { ok: true }
  }

  function startDawn(): ActionResult {
    if (phase.value !== 'gathering') {
      return { ok: false, error: 'dawnOnlyAfterGathering' }
    }

    phase.value = 'dawn'

    return { ok: true }
  }

  function completeDawn(): ActionResult {
    if (phase.value !== 'dawn') {
      return { ok: false, error: 'dawnNotActive' }
    }

    phase.value = 'day'

    return { ok: true }
  }

  function startNight(): ActionResult {
    if (phase.value !== 'day') {
      return { ok: false, error: 'nightOnlyFromDay' }
    }

    nightNumber.value += 1
    nightTargetId.value = null
    nightTargetFate.value = null
    phase.value = 'night-witches'

    return { ok: true }
  }

  function selectNightTarget(playerId: string): ActionResult {
    if (phase.value !== 'night-witches') {
      return { ok: false, error: 'targetOnlyDuringWitches' }
    }

    const target = players.value.find((player) => player.id === playerId)
    if (!target) {
      return { ok: false, error: 'playerNotFound' }
    }
    if (!target.alive) {
      return { ok: false, error: 'cannotTargetEliminated' }
    }

    nightTargetId.value = target.id
    return { ok: true }
  }

  function advanceNightStep(): ActionResult {
    const nextPhase = NEXT_NIGHT_PHASE[phase.value]
    if (!nextPhase) {
      return { ok: false, error: 'noActiveNightStep' }
    }

    if (phase.value === 'night-witches' && !nightTargetPlayer.value) {
      return { ok: false, error: 'selectWitchTargetBeforeContinue' }
    }

    phase.value = nextPhase

    return { ok: true }
  }

  function setNightTargetFate(fate: NightTargetFate): ActionResult {
    if (phase.value !== 'reveal') {
      return { ok: false, error: 'fateOnlyDuringReveal' }
    }

    const target = nightTargetPlayer.value
    if (!target) {
      return { ok: false, error: 'noVictimToMark' }
    }

    nightTargetFate.value = fate
    target.alive = fate === 'saved'
    return { ok: true }
  }

  function proceedToDay(): ActionResult {
    if (phase.value !== 'reveal') {
      return { ok: false, error: 'noActiveReveal' }
    }

    if (nightTargetPlayer.value && nightTargetFate.value === null) {
      return { ok: false, error: 'markVictimFateBeforeContinue' }
    }

    nightTargetId.value = null
    nightTargetFate.value = null
    phase.value = 'day'
    return { ok: true }
  }

  function declareVictory(outcome: VictoryPhase): ActionResult {
    if (phase.value !== 'day') {
      return { ok: false, error: 'victoryOnlyDuringDay' }
    }

    phase.value = outcome
    return { ok: true }
  }

  function resetGame(): void {
    suppressPersistence = true
    try {
      phase.value = 'lobby'
      players.value = []
      nightNumber.value = 0
      nightTargetId.value = null
      nightTargetFate.value = null
      clearPersistedState()
    } finally {
      suppressPersistence = false
    }
  }

  function restartWithPlayers(): void {
    suppressPersistence = true
    try {
      phase.value = 'lobby'
      nightNumber.value = 0
      nightTargetId.value = null
      nightTargetFate.value = null
      players.value = players.value.map((player) => ({ ...player, alive: true }))
    } finally {
      suppressPersistence = false
    }
    if (persistenceEnabled) savePersistedState(snapshot())
  }

  return {
    phase,
    players,
    nightNumber,
    nightTargetId,
    nightTargetFate,
    nightTargetPlayer,
    alivePlayers,
    availableCharacters,
    canStartGame,
    addPlayer,
    removePlayer,
    updatePlayerCharacter,
    setPlayerAlive,
    startGame,
    startDawn,
    completeDawn,
    startNight,
    selectNightTarget,
    advanceNightStep,
    setNightTargetFate,
    proceedToDay,
    declareVictory,
    resetGame,
    restartWithPlayers,
    restore
  }
})
