export type CharacterId =
  | 'abigail-williams'
  | 'cotton-mather'
  | 'george-burroughs'
  | 'giles-corey'
  | 'john-proctor'
  | 'martha-corey'
  | 'mary-warren'
  | 'rebecca-nurse'
  | 'samuel-parris'
  | 'sarah-good'
  | 'tituba'
  | 'william-phips'

export interface SalemCharacter {
  id: CharacterId
  name: string
  accentColor: string
}

export type GameErrorKey =
  | 'lobbyOnlyRegister'
  | 'missingPlayerName'
  | 'missingCharacter'
  | 'maxPlayersReached'
  | 'invalidCharacter'
  | 'characterAlreadyTaken'
  | 'lobbyOnlyChangeCharacter'
  | 'invalidPlayerOrCharacter'
  | 'playerCountOutOfRange'
  | 'dawnOnlyAfterGathering'
  | 'dawnNotActive'
  | 'nightOnlyFromDay'
  | 'targetOnlyDuringWitches'
  | 'playerNotFound'
  | 'cannotTargetEliminated'
  | 'noActiveNightStep'
  | 'selectWitchTargetBeforeContinue'
  | 'fateOnlyDuringReveal'
  | 'noVictimToMark'
  | 'noActiveReveal'
  | 'markVictimFateBeforeContinue'
  | 'victoryOnlyDuringDay'
  | 'statusOnlyAfterLobby'

export type VictoryPhase = 'victory-villagers' | 'victory-witches'

export type GamePhase =
  | 'lobby'
  | 'gathering'
  | 'dawn'
  | 'day'
  | 'night-witches'
  | 'night-constable'
  | 'night-confession'
  | 'reveal'
  | VictoryPhase

export interface Player {
  id: string
  name: string
  characterId: CharacterId
  alive: boolean
}

export type NightTargetFate = 'saved' | 'died'

export interface ActionResult {
  ok: boolean
  error?: GameErrorKey
}
