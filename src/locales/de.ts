import type { LocaleMessages } from '@/locales/types'
import { MAX_PLAYERS, MIN_PLAYERS } from '@/stores/gameStore'

export const de: LocaleMessages = {
  app: {
    title: 'Salem 1692',
    name: 'Salem 1692 Spielleiter',
    description:
      'Salem 1692 Spielleiter ist ein Begleiter für das Brettspiel für 4–12 Spieler mit geführter Erzählung auf Englisch, Spanisch und Deutsch.',
    documentTitle: 'Salem 1692 · Spielleiter'
  },
  common: {
    loading: 'Salem 1692 wird geladen…',
    close: 'Schließen',
    yes: 'JA',
    no: 'NEIN',
    avatarLabel: (number) => `Avatar ${String(number)}`,
    playersCount: (count) => (count === 1 ? '1 Spieler' : `${String(count)} Spieler`),
    playersProgress: (count, max) => `${String(count)} / ${String(max)} Spieler`
  },
  audio: {
    speaking: 'Spielleiter spricht…',
    paused: 'Audio pausiert',
    replay: 'Audio wiederholen'
  },
  header: {
    wakeActive: 'Bildschirm aktiv',
    wakeUnsupported: 'Kein Wake Lock',
    wakeStandard: 'Standardbildschirm',
    wakeStandby: 'Bereitschaft',
    enterFullscreen: 'Vollbild',
    exitFullscreen: 'Vollbild beenden'
  },
  settings: {
    title: 'Einstellungen',
    languageLabel: 'Sprache',
    soundLabel: 'Ton',
    soundToggleLabel: 'Ton umschalten',
    openGuide: 'Spielanleitung',
    witchVoiceLabel: 'Hexenlachen-Experiment',
    witchVoiceToggleLabel: 'Hexenlachen per Sprachauslöser umschalten',
    witchVoiceHint:
      'Hört am Tag auf „Hexe“ oder „Hexen“ und lacht nach 3–6 Erwähnungen. Lädt ein Sprachmodell (~32 MB) auf dieses Gerät; Audio verlässt es nie.',
    witchVoiceLoading: (percent) =>
      percent === null
        ? 'Sprachmodell wird geladen…'
        : `Sprachmodell wird geladen… ${String(percent)} %`,
    witchVoiceReady: 'Modell bereit. Das Zuhören startet am Tag.',
    witchVoiceErrors: {
      unsupported:
        'Sprachauslöser wird von diesem Browser nicht unterstützt. Der zufällige Lach-Timer bleibt aktiv.',
      microphone: 'Kein Mikrofonzugriff. Der zufällige Lach-Timer bleibt aktiv.',
      model: 'Sprachmodell konnte nicht geladen werden. Der zufällige Lach-Timer bleibt aktiv.'
    }
  },
  support: {
    openKofi: 'Ko-fi unterstützen',
    loadError: 'Das Ko-fi-Widget konnte nicht geöffnet werden. Prüfe deine Verbindung und versuche es erneut.'
  },
  phases: {
    lobby: 'Lobby',
    gathering: 'Morgengrauen vorbereiten',
    dawn: 'Morgengrauen',
    day: 'Tag in Salem',
    night: (nightNumber) => `Nacht ${String(nightNumber)}`,
    reveal: (nightNumber) => `Tagesanbruch · Nacht ${String(nightNumber)}`,
    gameOver: 'Spielende'
  },
  gameMaster: {
    gatheringTitle: 'Dorf versammelt',
    gatheringHint: 'Prüft alle Teilnehmenden, bevor ihr die Augen schließt und das Morgengrauen beginnt.',
    startDawn: 'Morgengrauen starten',
    dayTitle: 'Tag in Salem',
    dayHint: 'Das Dorf diskutiert, zieht Karten und spielt Anklagen am Tisch. Wenn die Nacht anbricht, geht es hier weiter.',
    startNight: 'Die Nacht bricht an',
    declareVictory: 'Sieg verkünden',
    newGame: 'Neues Spiel',
    inProgressBadge: 'Läuft',
    inProgressHint: 'Folge den Anweisungen auf dem Bildschirm, um die Runde fortzusetzen.',
    restartTitle: 'Nochmal mit dieser Gruppe spielen?',
    restartReviewHint: 'Bei der Überprüfung bleiben die Namen erhalten. Ihr könnt die Avatare wechseln.',
    restartDiscardHint: 'Zurück zum Start verwirft die Gruppe.',
    restartReviewAction: 'Ja, Avatare prüfen',
    restartEmptyAction: 'Nein, zurück zum Start',
    witchVoiceBadgePreparing: 'Vorbereitung',
    witchVoiceBadgeListening: 'Hört zu',
    witchVoiceBadgeLaughing: 'Lacht',
    witchVoiceBadgePaused: 'Pausiert',
    witchVoiceBadgeFallback: 'Timer',
    witchVoiceDownloading: (percent) =>
      percent === null
        ? 'Sprachmodell wird geladen…'
        : `Sprachmodell wird geladen… ${String(percent)} % · Timer aktiv`,
    witchVoiceStarting: 'Mikrofon wird gestartet…',
    witchVoiceListening: (word, heard, target) =>
      `„${word}“ gehört: ${String(heard)} von ${String(target)}`,
    witchVoiceLaughing: 'Das Zuhören geht nach dem Lachen weiter.',
    witchVoicePaused: 'Ton ist stumm — Zuhören pausiert.',
    witchVoiceFallback: 'Sprachauslöser nicht verfügbar — Zufalls-Timer aktiv.'
  },
  lobby: {
    registrationTitle: 'Spieler anmelden',
    reviewTitle: 'Avatare prüfen',
    registrationHint: (min, max) =>
      `Melde ${String(min)} bis ${String(max)} Spieler mit einzigartigen Avataren an.`,
    reviewHint: 'Feste Namen · Avatare wechseln',
    playerNameLabel: 'Spielername',
    playerNamePlaceholder: 'z. B. Ana',
    addPlayer: 'Spieler hinzufügen',
    change: 'Ändern',
    changeAvatarAria: (name) => `Avatar von ${name} ändern`,
    remove: 'Entfernen',
    removePlayerAria: (name) => `${name} entfernen`,
    emptyPlayers: 'Noch keine Spieler angemeldet.',
    buyGame: 'Salem 1692 als Brettspiel kaufen',
    welcomeTitle: 'Begrüßung',
    welcomeHint: 'Nur beim nächsten Spiel.',
    welcomeToggleLabel: 'Begrüßung abspielen',
    play: 'Spielen',
    pickerTitle: 'Wähle deinen Avatar',
    avatarHint: 'Dein Avatar dient nur zur Anzeige. Deine Karte bestimmt deinen Charakter.',
    takenBadge: 'Vergeben',
    selectedBadge: 'Ausgewählt',
    information: {
      title: 'Über Salem 1692',
      featuresTitle: 'Funktionen',
      features: [
        '4–12 Spieler mit einzigartigen Avataren anmelden.',
        'Geführte Phasen Morgengrauen, Tag und Nacht mit gesprochener Erzählung.',
        'Läuft im Browser auf einem Smartphone in der Tischmitte.',
        'Hält den Bildschirm aktiv, mit Vollbildmodus und integrierter Anleitung.'
      ],
      faqTitle: 'Häufige Fragen',
      faqs: [
        {
          question: 'Was ist Salem 1692 Spielleiter?',
          answer:
            'Salem 1692 Spielleiter ist ein Browser-Begleiter für das Brettspiel Salem 1692, der die Spieleranmeldung und die Phasen Morgengrauen, Tag und Nacht von einem Smartphone am Tisch aus anleitet.'
        },
        {
          question: 'Wie viele Spieler werden unterstützt?',
          answer: 'Unterstützt werden 4 bis 12 Spieler, jeder mit einem einzigartigen Avatar.'
        },
        {
          question: 'In welchen Sprachen ist die App verfügbar?',
          answer:
            'Benutzeroberfläche und geführte Erzählung sind auf Englisch, Spanisch und Deutsch verfügbar.'
        },
        {
          question: 'Muss ich eine App installieren?',
          answer: 'Nein. Die App läuft in einem modernen Webbrowser und erfordert keine Installation.'
        }
      ]
    }
  },
  guide: {
    title: 'Salem 1692 Anleitung',
    townGoalBadge: 'Dorf: Hexen enttarnen',
    witchesGoalBadge: 'Hexen: Dorf auslöschen',
    dawnHeading: '1. Morgengrauen (Start)',
    dawnBody: [
      'Der ',
      { text: 'Büttel', tone: 'strong' },
      ' ist eine zu Beginn verdeckt ausgeteilte Gerichtskarte (er wacht im Morgengrauen nicht auf). Alle schließen die Augen; die Hexen wachen still auf, erkennen einander und legen die ',
      { text: 'Schwarze Katze', tone: 'strong' },
      ' auf den Tisch, um zu zeigen, wer das Spiel beginnt.'
    ],
    tableAriaLabel: 'Offizielle Hexenanzahl nach Spielerzahl',
    tablePlayersHeader: 'Spieler',
    tableWitchCardsHeader: 'Hexenkarten',
    tableDawnWitchesHeader: 'Hexen (Start)',
    dayHeading: '2. Der Tag & die 5 Gesetze',
    dayRules: [
      [
        'In deinem Zug: ',
        { text: '2 Karten ziehen', tone: 'strong' },
        ' oder ',
        { text: 'Karten spielen', tone: 'strong' },
        ' auf andere.'
      ],
      [
        'Bei ',
        { text: '7 Anklagen', tone: 'strong' },
        ' (rote Karten) wird eine Gerichtskarte aufgedeckt.'
      ],
      [
        'Du darfst niemals Karten oder den ',
        { text: 'Hammer', tone: 'strong' },
        ' auf dich selbst spielen.'
      ],
      ['Beim Ausscheiden hast du 3 letzte Worte und schweigst danach.']
    ],
    nightHeading: '3. Die Nacht',
    nightRules: [
      [
        { text: 'Hexen:', tone: 'strong' },
        ' öffnen die Augen und legen die Mordkarte auf ihr Opfer.'
      ],
      [
        { text: 'Büttel:', tone: 'strong' },
        ' wenn seine Gerichtskarte noch verdeckt im Spiel liegt, legt er den ',
        { text: 'Hammer', tone: 'strong' },
        ' auf einen anderen Spieler (niemals auf sich selbst).'
      ],
      [
        { text: 'Geständnis:', tone: 'strong' },
        ' alle wachen auf; vor der Enthüllung darf jeder, der möchte, ',
        { text: 'Gestehen', tone: 'em' },
        ', indem er 1 Gerichtskarte umdreht, um sich diese Nacht zu retten.'
      ],
      [
        { text: 'Enthüllung:', tone: 'strong' },
        ' die Mordkarte wird aufgedeckt (gerettet durch Hammer, Geständnis oder Asyl); stirbt das Opfer, spricht es 3 letzte Worte und der Ablagestapel wird mit der Nachtkarte unter den Nachziehstapel gemischt.'
      ]
    ],
    fullRulesLink: 'Vollständige Regeln ansehen (Ultra BoardGames) ↗',
    acknowledge: 'Verstanden'
  },
  dawn: {
    title: 'Morgengrauen · Hexen',
    instructions:
      'Alle schließen die Augen. Hexen, öffnet still die Augen, erkennt einander und legt die Schwarze Katze auf den Tisch. Schließt danach die Augen und drückt den Knopf, um das Dorf zu wecken.',
    wakeTown: 'Dorf wecken'
  },
  night: {
    witchesTitle: (nightNumber) => `Nacht ${String(nightNumber)} · Hexen`,
    constableTitle: (nightNumber) => `Nacht ${String(nightNumber)} · Büttel`,
    confessionTitle: (nightNumber) => `Nacht ${String(nightNumber)} · Geständnis`,
    witchesIntro:
      'Die Nacht ist angebrochen. Alle schließen die Augen. Hexen, wacht still auf und wählt euer Opfer.',
    constableIntro:
      'Die Hexen schließen die Augen. Büttel, wenn deine Karte noch verdeckt im Spiel liegt, wach auf und lege den Hammer auf einen anderen Spieler (niemals auf dich selbst).',
    confessionIntro:
      'Der Büttel schließt die Augen. Dorf Salem, wacht alle auf. Bevor das Opfer enthüllt wird, darf jeder, der gestehen möchte, 1 Gerichtskarte umdrehen, um sich diese Nacht zu retten.',
    targetPrompt: 'Wählt das Opfer dieser Nacht:',
    next: 'Weiter',
    reveal: 'Enthüllen',
    constableWaiting: (seconds) => `Ansage läuft (${String(seconds)} s)`,
    constableAdvancing: (seconds) => `Weiter in ${String(seconds)} s`
  },
  reveal: {
    title: (nightNumber) => `Tagesanbruch · Nacht ${String(nightNumber)}`,
    outcomeBadge: 'Auflösung der Nacht',
    noTarget: 'Heute Nacht wurde kein Opfer gewählt',
    fateLabel: 'Schicksal des Opfers',
    fateSavedBadge: 'Lebt',
    fateDiedBadge: 'Ausgeschieden',
    fateUnmarkedBadge: 'Offen',
    markSaved: 'Gerettet',
    markDied: 'Stirbt',
    rule1:
      'Hat das Opfer den Hammer des Büttels, heute Nacht gestanden oder ist es im Asyl, wird es gerettet.',
    rule2: 'Stirbt es, deckt es seine Gerichtskarten auf und spricht seine drei letzten Worte.',
    rule3:
      'Mischt den Ablagestapel zusammen mit der Nachtkarte unter den Nachziehstapel, bevor ihr fortfahrt.',
    continueToDay: 'Weiter zum Tag'
  },
  village: {
    sceneLabel: 'Dorf Salem 1692',
    emptySquare: 'Der Dorfplatz von Salem erwartet die Bewohner.',
    spriteAlive: 'lebendig',
    spriteDead: 'ausgeschieden',
    spriteBlackCatAria: ', trägt die Schwarze Katze',
    blackCatBadge: 'Schwarze Katze',
    eliminatedStatus: 'Ausgeschieden',
    statusAction: (name) => `Status von ${name} ändern`,
    statusTitle: (name) => `Status von ${name}`,
    statusAlive: 'Lebt',
    statusEliminated: 'Eliminiert',
    startTransitionAria: 'Das Spiel beginnt in Salem 1692',
    startTransitionBadge: 'Das Morgengrauen naht',
    startTransitionSubtitle: 'Das Dorf versammelt sich vor dem Morgengrauen',
    startTransitionHint: 'Tippen oder Escape drücken, um fortzufahren',
    victoryDialogTitle: 'Wer hat gewonnen?',
    victoryDialogHint: 'Wähle eine Seite, um das Spiel zu beenden.',
    victoryChooseTown: 'Das Dorf',
    victoryChooseWitches: 'Die Hexen',
    villagersWinTitle: 'Das Dorf gewinnt!',
    villagersWinMessage: 'Salem ist von den Hexen befreit.',
    witchesWinTitle: 'Die Hexen gewinnen!',
    witchesWinMessage: 'Ach, wenn ihr nur eure Gesichter sehen könntet! Salem gehört uns!'
  },
  errors: {
    lobbyOnlyRegister: 'Spieler können nur in der Lobby registriert werden.',
    missingPlayerName: 'Gib den Namen des Spielers ein.',
    missingCharacter: 'Wähle einen Avatar.',
    maxPlayersReached: `Das Maximum liegt bei ${String(MAX_PLAYERS)} Spielern.`,
    invalidCharacter: 'Ungültiger Avatar.',
    characterAlreadyTaken: 'Dieser Avatar wurde bereits gewählt.',
    lobbyOnlyChangeCharacter: 'Avatare können nur in der Lobby geändert werden.',
    invalidPlayerOrCharacter: 'Ungültiger Spieler oder Avatar.',
    playerCountOutOfRange: `Zum Starten werden ${String(MIN_PLAYERS)} bis ${String(MAX_PLAYERS)} Spieler benötigt.`,
    dawnOnlyAfterGathering: 'Das Morgengrauen beginnt erst, wenn das Dorf versammelt ist.',
    dawnNotActive: 'Das Morgengrauen ist nicht aktiv.',
    nightOnlyFromDay: 'Die Nacht kann nur vom Tag aus beginnen.',
    targetOnlyDuringWitches: 'Das Opfer kann nur während des Zuges der Hexen gewählt werden.',
    playerNotFound: 'Spieler nicht gefunden.',
    cannotTargetEliminated: 'Ein ausgeschiedener Spieler kann nicht gewählt werden.',
    noActiveNightStep: 'Es gibt keinen aktiven Nachtschritt zum Fortfahren.',
    selectWitchTargetBeforeContinue: 'Wählt das Opfer der Hexen, bevor ihr fortfahrt.',
    fateOnlyDuringReveal: 'Das Schicksal kann nur während der Enthüllung markiert werden.',
    noVictimToMark: 'Es gibt kein Opfer zu markieren.',
    noActiveReveal: 'Es gibt keine aktive Enthüllung.',
    markVictimFateBeforeContinue: 'Markiert, ob das Opfer gerettet wird oder stirbt, bevor ihr fortfahrt.',
    victoryOnlyDuringDay: 'Der Sieg kann nur am Tag verkündet werden.',
    statusOnlyAfterLobby: 'Der Spielerstatus kann nur nach der Lobby geändert werden.'
  }
}
