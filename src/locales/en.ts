import type { LocaleMessages } from '@/locales/types'
import { MAX_PLAYERS, MIN_PLAYERS } from '@/stores/gameStore'

export const en: LocaleMessages = {
  app: {
    title: 'Salem 1692',
    name: 'Salem 1692 Game Master',
    description:
      'Salem 1692 Game Master is a board game companion for 4–12 players with guided narration in English, Spanish and German.',
    documentTitle: 'Salem 1692 · Game Master'
  },
  common: {
    loading: 'Loading Salem 1692…',
    close: 'Close',
    yes: 'YES',
    no: 'NO',
    avatarLabel: (number) => `Avatar ${String(number)}`,
    playersCount: (count) => (count === 1 ? '1 player' : `${String(count)} players`),
    playersProgress: (count, max) => `${String(count)} / ${String(max)} players`
  },
  audio: {
    speaking: 'Game Master speaking…',
    paused: 'Audio paused',
    replay: 'Replay audio'
  },
  header: {
    wakeActive: 'Screen active',
    wakeUnsupported: 'No Wake Lock',
    wakeStandard: 'Standard screen',
    wakeStandby: 'Standby',
    enterFullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen'
  },
  settings: {
    title: 'Settings',
    languageLabel: 'Language',
    soundLabel: 'Audio',
    soundToggleLabel: 'Toggle audio',
    openGuide: 'Game guide',
    witchVoiceLabel: 'Witch laugh experiment',
    witchVoiceToggleLabel: 'Toggle witch voice experiment',
    witchVoiceHint:
      'Listens for “witch” or “witches” during the day and laughs after 3–6 mentions. Downloads a ~32 MB speech model on this device; audio never leaves it.',
    witchVoiceLoading: (percent) =>
      percent === null
        ? 'Downloading speech model…'
        : `Downloading speech model… ${String(percent)}%`,
    witchVoiceReady: 'Speech model ready. Listening runs during the Day.',
    witchVoiceErrors: {
      unsupported:
        'Voice trigger is not supported by this browser. The random laugh timer stays active.',
      microphone: 'Microphone access failed. The random laugh timer stays active.',
      model: 'Could not load the speech model. The random laugh timer stays active.'
    }
  },
  support: {
    openKofi: 'Support on Ko-fi',
    loadError: 'Could not open the Ko-fi widget. Check your connection and try again.'
  },
  phases: {
    lobby: 'Lobby',
    gathering: 'Preparing Dawn',
    dawn: 'Dawn',
    day: 'Day in Salem',
    night: (nightNumber) => `Night ${String(nightNumber)}`,
    reveal: (nightNumber) => `Daybreak · Night ${String(nightNumber)}`,
    gameOver: 'Game over'
  },
  gameMaster: {
    gatheringTitle: 'Town gathered',
    gatheringHint: 'Review the participants before closing eyes and starting Dawn.',
    startDawn: 'Start Dawn',
    dayTitle: 'Day in Salem',
    dayHint: 'The town debates, draws cards, and plays accusations at the table. When night falls, continue here.',
    startNight: 'Night falls',
    declareVictory: 'Declare victory',
    newGame: 'New game',
    inProgressBadge: 'In progress',
    inProgressHint: 'Follow the on-screen instructions to continue the round.',
    restartTitle: 'Play again with this group?',
    restartReviewHint: 'When reviewing, you keep the names. You can change avatars.',
    restartDiscardHint: 'Returning to the start discards the group.',
    restartReviewAction: 'Yes, review avatars',
    restartEmptyAction: 'No, back to start',
    witchVoiceBadgePreparing: 'Preparing',
    witchVoiceBadgeListening: 'Listening',
    witchVoiceBadgeLaughing: 'Laughing',
    witchVoiceBadgePaused: 'Paused',
    witchVoiceBadgeFallback: 'Fallback',
    witchVoiceDownloading: (percent) =>
      percent === null
        ? 'Downloading speech model…'
        : `Downloading speech model… ${String(percent)}% · timer active`,
    witchVoiceStarting: 'Starting microphone…',
    witchVoiceListening: (word, heard, target) =>
      `“${word}” heard ${String(heard)} of ${String(target)} times`,
    witchVoiceLaughing: 'Listening resumes after the laugh.',
    witchVoicePaused: 'Audio is muted — voice trigger paused.',
    witchVoiceFallback: 'Voice trigger unavailable — random timer active.'
  },
  lobby: {
    registrationTitle: 'Player registration',
    reviewTitle: 'Review avatars',
    registrationHint: (min, max) =>
      `Register between ${String(min)} and ${String(max)} players with unique avatars.`,
    reviewHint: 'Fixed names · Change avatars',
    playerNameLabel: 'Player name',
    playerNamePlaceholder: 'e.g. Ana',
    addPlayer: 'Add player',
    change: 'Change',
    changeAvatarAria: (name) => `Change avatar for ${name}`,
    remove: 'Remove',
    removePlayerAria: (name) => `Remove ${name}`,
    emptyPlayers: 'No players registered yet.',
    buyGame: 'Buy the Salem 1692 board game',
    welcomeTitle: 'Welcome message',
    welcomeHint: 'Next game only.',
    welcomeToggleLabel: 'Play welcome message',
    play: 'Play',
    pickerTitle: 'Choose your avatar',
    avatarHint: 'Your avatar is just for display. Your card determines your character.',
    takenBadge: 'Taken',
    selectedBadge: 'Selected',
    information: {
      title: 'About Salem 1692',
      featuresTitle: 'Features',
      features: [
        'Register 4–12 players with unique avatars.',
        'Guided Dawn, Day and Night phases with spoken narration.',
        'Runs in the browser on one phone at the center of the table.',
        'Screen wake lock, fullscreen mode and an in-app rules guide.'
      ],
      faqTitle: 'Frequently asked questions',
      faqs: [
        {
          question: 'What is Salem 1692 Game Master?',
          answer:
            'It is a browser companion for the Salem 1692 board game that guides player setup and the Dawn, Day and Night phases from one phone at the table.'
        },
        {
          question: 'How many players are supported?',
          answer: 'It supports 4 to 12 players, each with a unique avatar.'
        },
        {
          question: 'Which languages are available?',
          answer: 'The interface and guided narration are available in English, Spanish and German.'
        },
        {
          question: 'Do I need to install an app?',
          answer: 'No. It runs in a modern web browser and requires no installation.'
        }
      ]
    }
  },
  guide: {
    title: 'Salem 1692 Guide',
    townGoalBadge: 'Town: reveal Witches',
    witchesGoalBadge: 'Witches: eliminate Town',
    dawnHeading: '1. Dawn (setup)',
    dawnBody: [
      'The ',
      { text: 'Constable', tone: 'strong' },
      ' is a face-down Tryal card dealt at setup (they do not wake at Dawn). Everyone closes their eyes; the Witches wake silently, recognize one another, and place the ',
      { text: 'Black Cat', tone: 'strong' },
      ' on the table to mark who starts the game.'
    ],
    tableAriaLabel: 'Official witch count by player count',
    tablePlayersHeader: 'Players',
    tableWitchCardsHeader: 'Witch Cards',
    tableDawnWitchesHeader: 'Dawn Witches',
    dayHeading: '2. Day & the 5 Laws',
    dayRules: [
      [
        'On your turn: ',
        { text: 'draw 2 cards', tone: 'strong' },
        ' or ',
        { text: 'play cards', tone: 'strong' },
        ' on others.'
      ],
      [
        'At ',
        { text: '7 accusations', tone: 'strong' },
        ' (red cards), a Tryal card is revealed.'
      ],
      [
        'You may never play cards or the ',
        { text: 'gavel', tone: 'strong' },
        ' on yourself.'
      ],
      ['When eliminated, you get 3 last words and then remain silent.']
    ],
    nightHeading: '3. Night',
    nightRules: [
      [
        { text: 'Witches:', tone: 'strong' },
        ' open their eyes and place the Kill card on their victim.'
      ],
      [
        { text: 'Constable:', tone: 'strong' },
        ' if their Tryal card is still hidden in play, they place the ',
        { text: 'gavel', tone: 'strong' },
        ' to protect another player (never themselves).'
      ],
      [
        { text: 'Confession:', tone: 'strong' },
        ' everyone wakes; before revealing, anyone who wishes may ',
        { text: 'Confess', tone: 'em' },
        ' by flipping 1 Tryal card to save themselves tonight.'
      ],
      [
        { text: 'Reveal:', tone: 'strong' },
        ' the Kill card is revealed (saved by gavel, Confession, or Asylum); if they die, they speak 3 last words and the discard pile is shuffled with the Night card at the bottom of the deck.'
      ]
    ],
    fullRulesLink: 'View full rules (Ultra BoardGames) ↗',
    acknowledge: 'Got it'
  },
  dawn: {
    title: 'Dawn · Witches',
    instructions:
      'Everyone close your eyes. Witches, open your eyes in silence, recognize each other, and place the Black Cat on the table. When finished, close your eyes and press the button to wake the town.',
    wakeTown: 'Wake the town'
  },
  night: {
    witchesTitle: (nightNumber) => `Night ${String(nightNumber)} · Witches`,
    constableTitle: (nightNumber) => `Night ${String(nightNumber)} · Constable`,
    confessionTitle: (nightNumber) => `Night ${String(nightNumber)} · Confession`,
    witchesIntro:
      'Night has fallen. Everyone close your eyes. Witches, wake in silence and select your victim.',
    constableIntro:
      'The witches close their eyes. Constable, if your card is still hidden in play, wake up and place the gavel on another player (never on yourself).',
    confessionIntro:
      'The Constable closes their eyes. Town of Salem, everyone wake up. Before revealing the victim, anyone who wishes to confess may flip 1 Tryal card to save themselves tonight.',
    targetPrompt: 'Choose tonight\'s victim:',
    next: 'Next',
    reveal: 'Reveal',
    constableWaiting: (seconds) => `Waiting for narration (${String(seconds)} s)`,
    constableAdvancing: (seconds) => `Advancing in ${String(seconds)} s`
  },
  reveal: {
    title: (nightNumber) => `Daybreak · Night ${String(nightNumber)}`,
    outcomeBadge: 'Night resolution',
    noTarget: 'No victim was selected tonight',
    fateLabel: 'Victim\'s fate',
    fateSavedBadge: 'Alive',
    fateDiedBadge: 'Eliminated',
    fateUnmarkedBadge: 'Unmarked',
    markSaved: 'Saved',
    markDied: 'Dies',
    rule1:
      'If the victim has the Constable\'s gavel, confessed tonight, or is in the Asylum, they are saved.',
    rule2: 'If they die, they reveal their Tryal cards and speak their three last words.',
    rule3:
      'Shuffle the discard pile together with the Night card at the bottom of the deck before continuing.',
    continueToDay: 'Continue to day'
  },
  village: {
    sceneLabel: 'Village of Salem 1692',
    emptySquare: 'Salem\'s square awaits the villagers.',
    spriteAlive: 'alive',
    spriteDead: 'eliminated',
    spriteBlackCatAria: ', Black Cat bearer',
    blackCatBadge: 'Black Cat',
    eliminatedStatus: 'Eliminated',
    statusAction: (name) => `Change status for ${name}`,
    statusTitle: (name) => `Status for ${name}`,
    statusAlive: 'Alive',
    statusEliminated: 'Eliminated',
    startTransitionAria: 'The game begins in Salem 1692',
    startTransitionBadge: 'Dawn approaches',
    startTransitionSubtitle: 'The town gathers before Dawn',
    startTransitionHint: 'Tap or press Escape to continue',
    victoryDialogTitle: 'Who won?',
    victoryDialogHint: 'Choose a side to end the game.',
    victoryChooseTown: 'The town',
    victoryChooseWitches: 'The witches',
    villagersWinTitle: 'The town wins!',
    villagersWinMessage: 'Salem is free from the witches.',
    witchesWinTitle: 'The witches win!',
    witchesWinMessage: 'Oh, if only you could see your faces! Salem is ours!'
  },
  errors: {
    lobbyOnlyRegister: 'You can only register players in the lobby.',
    missingPlayerName: 'Enter the player\'s name.',
    missingCharacter: 'Choose an avatar.',
    maxPlayersReached: `The maximum is ${String(MAX_PLAYERS)} players.`,
    invalidCharacter: 'Invalid avatar.',
    characterAlreadyTaken: 'That avatar has already been chosen.',
    lobbyOnlyChangeCharacter: 'You can only change avatars in the lobby.',
    invalidPlayerOrCharacter: 'Invalid player or avatar.',
    playerCountOutOfRange: `Between ${String(MIN_PLAYERS)} and ${String(MAX_PLAYERS)} players are needed to start.`,
    dawnOnlyAfterGathering: 'Dawn can only start after gathering the town.',
    dawnNotActive: 'Dawn is not active.',
    nightOnlyFromDay: 'Night can only start from day.',
    targetOnlyDuringWitches: 'You can only choose the victim during the witches\' turn.',
    playerNotFound: 'Player not found.',
    cannotTargetEliminated: 'You cannot choose an eliminated player.',
    noActiveNightStep: 'There is no active night step to advance.',
    selectWitchTargetBeforeContinue: 'Select the witches\' victim before continuing.',
    fateOnlyDuringReveal: 'You can only mark the fate during the reveal.',
    noVictimToMark: 'There is no victim to mark.',
    noActiveReveal: 'There is no active reveal.',
    markVictimFateBeforeContinue: 'Mark whether the victim is saved or dies before continuing.',
    victoryOnlyDuringDay: 'You can only declare victory during the day.',
    statusOnlyAfterLobby: 'You can only change player status after the lobby.'
  }
}
