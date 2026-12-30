import type { GameErrorKey } from '@/types/game'
import type { WitchVoiceError } from '@/types/witchVoice'

export type SupportedLocale = 'en' | 'de' | 'es'

export type GuideSegment = string | { text: string; tone: 'strong' | 'em' }

export interface LocaleMessages {
  app: {
    title: string
    name: string
    description: string
    documentTitle: string
  }
  common: {
    loading: string
    close: string
    yes: string
    no: string
    avatarLabel: (number: number) => string
    playersCount: (count: number) => string
    playersProgress: (count: number, max: number) => string
  }
  audio: {
    speaking: string
    paused: string
    replay: string
  }
  header: {
    wakeActive: string
    wakeUnsupported: string
    wakeStandard: string
    wakeStandby: string
    enterFullscreen: string
    exitFullscreen: string
  }
  settings: {
    title: string
    languageLabel: string
    soundLabel: string
    soundToggleLabel: string
    openGuide: string
    witchVoiceLabel: string
    witchVoiceToggleLabel: string
    witchVoiceHint: string
    witchVoiceLoading: (percent: number | null) => string
    witchVoiceReady: string
    witchVoiceErrors: Record<WitchVoiceError, string>
  }
  support: {
    openKofi: string
    loadError: string
  }
  phases: {
    lobby: string
    gathering: string
    dawn: string
    day: string
    night: (nightNumber: number) => string
    reveal: (nightNumber: number) => string
    gameOver: string
  }
  gameMaster: {
    gatheringTitle: string
    gatheringHint: string
    startDawn: string
    dayTitle: string
    dayHint: string
    startNight: string
    declareVictory: string
    newGame: string
    inProgressBadge: string
    inProgressHint: string
    restartTitle: string
    restartReviewHint: string
    restartDiscardHint: string
    restartReviewAction: string
    restartEmptyAction: string
    witchVoiceBadgePreparing: string
    witchVoiceBadgeListening: string
    witchVoiceBadgeLaughing: string
    witchVoiceBadgePaused: string
    witchVoiceBadgeFallback: string
    witchVoiceDownloading: (percent: number | null) => string
    witchVoiceStarting: string
    witchVoiceListening: (word: string, heard: number, target: number) => string
    witchVoiceLaughing: string
    witchVoicePaused: string
    witchVoiceFallback: string
  }
  lobby: {
    registrationTitle: string
    reviewTitle: string
    registrationHint: (min: number, max: number) => string
    reviewHint: string
    playerNameLabel: string
    playerNamePlaceholder: string
    addPlayer: string
    change: string
    changeAvatarAria: (name: string) => string
    remove: string
    removePlayerAria: (name: string) => string
    emptyPlayers: string
    buyGame: string
    welcomeTitle: string
    welcomeHint: string
    welcomeToggleLabel: string
    play: string
    pickerTitle: string
    avatarHint: string
    takenBadge: string
    selectedBadge: string
    information: {
      title: string
      featuresTitle: string
      features: readonly string[]
      faqTitle: string
      faqs: readonly { question: string; answer: string }[]
    }
  }
  guide: {
    title: string
    townGoalBadge: string
    witchesGoalBadge: string
    dawnHeading: string
    dawnBody: readonly GuideSegment[]
    tableAriaLabel: string
    tablePlayersHeader: string
    tableWitchCardsHeader: string
    tableDawnWitchesHeader: string
    dayHeading: string
    dayRules: readonly (readonly GuideSegment[])[]
    nightHeading: string
    nightRules: readonly (readonly GuideSegment[])[]
    fullRulesLink: string
    acknowledge: string
  }
  dawn: {
    title: string
    instructions: string
    wakeTown: string
  }
  night: {
    witchesTitle: (nightNumber: number) => string
    constableTitle: (nightNumber: number) => string
    confessionTitle: (nightNumber: number) => string
    witchesIntro: string
    constableIntro: string
    confessionIntro: string
    targetPrompt: string
    next: string
    reveal: string
    constableWaiting: (seconds: number) => string
    constableAdvancing: (seconds: number) => string
  }
  reveal: {
    title: (nightNumber: number) => string
    outcomeBadge: string
    noTarget: string
    fateLabel: string
    fateSavedBadge: string
    fateDiedBadge: string
    fateUnmarkedBadge: string
    markSaved: string
    markDied: string
    rule1: string
    rule2: string
    rule3: string
    continueToDay: string
  }
  village: {
    sceneLabel: string
    emptySquare: string
    spriteAlive: string
    spriteDead: string
    spriteBlackCatAria: string
    blackCatBadge: string
    eliminatedStatus: string
    statusAction: (name: string) => string
    statusTitle: (name: string) => string
    statusAlive: string
    statusEliminated: string
    startTransitionAria: string
    startTransitionBadge: string
    startTransitionSubtitle: string
    startTransitionHint: string
    victoryDialogTitle: string
    victoryDialogHint: string
    victoryChooseTown: string
    victoryChooseWitches: string
    villagersWinTitle: string
    villagersWinMessage: string
    witchesWinTitle: string
    witchesWinMessage: string
  }
  errors: Record<GameErrorKey, string>
}
