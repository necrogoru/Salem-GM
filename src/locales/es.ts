import type { LocaleMessages } from '@/locales/types'
import { MAX_PLAYERS, MIN_PLAYERS } from '@/stores/gameStore'

export const es: LocaleMessages = {
  app: {
    title: 'Salem 1692',
    name: 'Salem 1692 Narrador',
    description:
      'Salem 1692 Narrador es un acompañante para el juego de mesa de 4 a 12 jugadores con narración guiada en inglés, español y alemán.',
    documentTitle: 'Salem 1692 · Narrador'
  },
  common: {
    loading: 'Cargando Salem 1692…',
    close: 'Cerrar',
    yes: 'SÍ',
    no: 'NO',
    avatarLabel: (number) => `Avatar ${String(number)}`,
    playersCount: (count) => (count === 1 ? '1 jugador' : `${String(count)} jugadores`),
    playersProgress: (count, max) => `${String(count)} / ${String(max)} jugadores`
  },
  audio: {
    speaking: 'Game Master hablando…',
    paused: 'Audio en pausa',
    replay: 'Repetir audio'
  },
  header: {
    wakeActive: 'Pantalla activa',
    wakeUnsupported: 'Sin Wake Lock',
    wakeStandard: 'Pantalla estándar',
    wakeStandby: 'En espera',
    enterFullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir de pantalla completa'
  },
  settings: {
    title: 'Ajustes',
    languageLabel: 'Idioma',
    soundLabel: 'Audio',
    soundToggleLabel: 'Activar o silenciar audio',
    openGuide: 'Guía del juego',
    witchVoiceLabel: 'Experimento: risa de brujas',
    witchVoiceToggleLabel: 'Activar experimento de voz de brujas',
    witchVoiceHint:
      'Escucha «bruja» o «brujas» durante el día y ríe tras 3–6 menciones. Descarga un modelo de voz de ~32 MB en este dispositivo; el audio no sale de él.',
    witchVoiceLoading: (percent) =>
      percent === null
        ? 'Descargando modelo de voz…'
        : `Descargando modelo de voz… ${String(percent)} %`,
    witchVoiceReady: 'Modelo listo. La escucha se activa durante el Día.',
    witchVoiceErrors: {
      unsupported:
        'Este navegador no admite el disparo por voz. El temporizador aleatorio de risa sigue activo.',
      microphone:
        'No se pudo acceder al micrófono. El temporizador aleatorio de risa sigue activo.',
      model:
        'No se pudo cargar el modelo de voz. El temporizador aleatorio de risa sigue activo.'
    }
  },
  support: {
    openKofi: 'Apoyar en Ko-fi',
    loadError: 'No se pudo abrir el widget de Ko-fi. Comprueba tu conexión e inténtalo de nuevo.'
  },
  phases: {
    lobby: 'Sala inicial',
    gathering: 'Preparando El Alba',
    dawn: 'El Alba',
    day: 'Día en Salem',
    night: (nightNumber) => `Noche ${String(nightNumber)}`,
    reveal: (nightNumber) => `Amanecer · Noche ${String(nightNumber)}`,
    gameOver: 'Fin de partida'
  },
  gameMaster: {
    gatheringTitle: 'Pueblo reunido',
    gatheringHint: 'Revisa a los participantes antes de cerrar los ojos e iniciar El Alba.',
    startDawn: 'Iniciar El Alba',
    dayTitle: 'Día en Salem',
    dayHint: 'El pueblo debate, roba cartas y juega acusaciones en la mesa. Cuando caiga la noche, continúa aquí.',
    startNight: 'Llegó la noche',
    declareVictory: 'Declarar victoria',
    newGame: 'Nueva partida',
    inProgressBadge: 'En curso',
    inProgressHint: 'Sigue las instrucciones en pantalla para continuar con la ronda.',
    restartTitle: '¿Jugar otra vez con este grupo?',
    restartReviewHint: 'Al revisar, conservas los nombres. Puedes cambiar los avatares.',
    restartDiscardHint: 'Volver al inicio descarta el grupo.',
    restartReviewAction: 'Sí, revisar avatares',
    restartEmptyAction: 'No, volver al inicio',
    witchVoiceBadgePreparing: 'Preparando',
    witchVoiceBadgeListening: 'Escuchando',
    witchVoiceBadgeLaughing: 'Riendo',
    witchVoiceBadgePaused: 'En pausa',
    witchVoiceBadgeFallback: 'Alternativa',
    witchVoiceDownloading: (percent) =>
      percent === null
        ? 'Descargando modelo de voz…'
        : `Descargando modelo de voz… ${String(percent)} % · temporizador activo`,
    witchVoiceStarting: 'Iniciando micrófono…',
    witchVoiceListening: (word, heard, target) =>
      `«${word}» escuchado ${String(heard)} de ${String(target)}`,
    witchVoiceLaughing: 'La escucha continúa tras la risa.',
    witchVoicePaused: 'Audio silenciado: escucha en pausa.',
    witchVoiceFallback: 'Disparo por voz no disponible: temporizador aleatorio activo.'
  },
  lobby: {
    registrationTitle: 'Registro de jugadores',
    reviewTitle: 'Revisa los avatares',
    registrationHint: (min, max) =>
      `Registra entre ${String(min)} y ${String(max)} jugadores con avatares únicos.`,
    reviewHint: 'Nombres fijos · Cambia avatares',
    playerNameLabel: 'Nombre del jugador',
    playerNamePlaceholder: 'Ej. Ana',
    addPlayer: 'Agregar jugador',
    change: 'Cambiar',
    changeAvatarAria: (name) => `Cambiar avatar de ${name}`,
    remove: 'Quitar',
    removePlayerAria: (name) => `Quitar a ${name}`,
    emptyPlayers: 'Aún no hay jugadores registrados.',
    buyGame: 'Comprar el juego de mesa Salem 1692',
    welcomeTitle: 'Mensaje de bienvenida',
    welcomeHint: 'Solo en la próxima partida.',
    welcomeToggleLabel: 'Reproducir mensaje de bienvenida',
    play: 'Jugar',
    pickerTitle: 'Elige tu avatar',
    avatarHint: 'Tu avatar es solo para mostrar. Tu carta determina tu personaje.',
    takenBadge: 'Elegido',
    selectedBadge: 'Seleccionado',
    information: {
      title: 'Acerca de Salem 1692',
      featuresTitle: 'Funciones',
      features: [
        'Registra de 4 a 12 jugadores con avatares únicos.',
        'Fases de El Alba, Día y Noche guiadas con narración en voz alta.',
        'Funciona en el navegador en un solo teléfono en el centro de la mesa.',
        'Mantiene la pantalla activa, con modo de pantalla completa y guía de reglas integrada.'
      ],
      faqTitle: 'Preguntas frecuentes',
      faqs: [
        {
          question: '¿Qué es Salem 1692 Narrador?',
          answer:
            'Es un acompañante en el navegador para el juego de mesa Salem 1692 que guía el registro de jugadores y las fases de El Alba, Día y Noche desde un solo teléfono en la mesa.'
        },
        {
          question: '¿Cuántos jugadores admite?',
          answer: 'Admite de 4 a 12 jugadores, cada uno con un avatar único.'
        },
        {
          question: '¿En qué idiomas está disponible?',
          answer:
            'La interfaz y la narración guiada están disponibles en inglés, español y alemán.'
        },
        {
          question: '¿Necesito instalar una aplicación?',
          answer: 'No. Funciona en un navegador web moderno y no requiere instalación.'
        }
      ]
    }
  },
  guide: {
    title: 'Guía de Salem 1692',
    townGoalBadge: 'Pueblo: revelar Brujas',
    witchesGoalBadge: 'Brujas: eliminar Pueblo',
    dawnHeading: '1. El Alba (inicio)',
    dawnBody: [
      'El ',
      { text: 'Alguacil', tone: 'strong' },
      ' es una carta de Juicio boca abajo repartida al inicio (no despierta en El Alba). Todos cierran los ojos; las Brujas despiertan en silencio, se reconocen y colocan el ',
      { text: 'Gato Negro', tone: 'strong' },
      ' sobre la mesa para marcar quién inicia la partida.'
    ],
    tableAriaLabel: 'Cantidad oficial de brujas según jugadores',
    tablePlayersHeader: 'Jugadores',
    tableWitchCardsHeader: 'Cartas de Bruja',
    tableDawnWitchesHeader: 'Brujas (Alba)',
    dayHeading: '2. El Día y las 5 Leyes',
    dayRules: [
      [
        'En tu turno: ',
        { text: 'roba 2 cartas', tone: 'strong' },
        ' o ',
        { text: 'juega cartas', tone: 'strong' },
        ' sobre otros.'
      ],
      [
        'Con ',
        { text: '7 acusaciones', tone: 'strong' },
        ' (cartas rojas) se revela una carta de Juicio.'
      ],
      [
        'Nunca puedes jugar cartas ni el ',
        { text: 'martillo', tone: 'strong' },
        ' sobre ti mismo.'
      ],
      ['Al morir tienes 3 últimas palabras y luego guardas silencio.']
    ],
    nightHeading: '3. La Noche',
    nightRules: [
      [
        { text: 'Brujas:', tone: 'strong' },
        ' abren los ojos y colocan la carta de Muerte sobre su víctima.'
      ],
      [
        { text: 'Alguacil:', tone: 'strong' },
        ' si su carta de Juicio sigue oculta en juego, coloca el ',
        { text: 'martillo', tone: 'strong' },
        ' para proteger a otro jugador (nunca a sí mismo).'
      ],
      [
        { text: 'Confesión:', tone: 'strong' },
        ' todos despiertan; antes de revelar, quien quiera puede ',
        { text: 'Confesar', tone: 'em' },
        ' volteando 1 carta de Juicio para salvarse esta noche.'
      ],
      [
        { text: 'Revelar:', tone: 'strong' },
        ' se revela la carta de Muerte (se salva con martillo, Confesión o Asilo); si muere, pronuncia 3 últimas palabras y se baraja el descarte con la carta de Noche al final del mazo.'
      ]
    ],
    fullRulesLink: 'Ver reglamento completo (Ultra BoardGames) ↗',
    acknowledge: 'Entendido'
  },
  dawn: {
    title: 'El Alba · Brujas',
    instructions:
      'Todos cierren los ojos. Brujas, abran los ojos en silencio, reconózcanse y coloquen el Gato Negro sobre la mesa. Al terminar, cierren los ojos y pulsen el botón para despertar al pueblo.',
    wakeTown: 'Despertar al pueblo'
  },
  night: {
    witchesTitle: (nightNumber) => `Noche ${String(nightNumber)} · Brujas`,
    constableTitle: (nightNumber) => `Noche ${String(nightNumber)} · Alguacil`,
    confessionTitle: (nightNumber) => `Noche ${String(nightNumber)} · Confesión`,
    witchesIntro:
      'Llegó la noche. Todos cierren los ojos. Brujas, despierten en silencio y seleccionen a su víctima.',
    constableIntro:
      'Las brujas cierran los ojos. Alguacil, si tu carta sigue oculta en juego, despierta y coloca el martillo sobre otro jugador (nunca sobre ti mismo).',
    confessionIntro:
      'El Alguacil cierra los ojos. Pueblo de Salem, despierten todos. Antes de revelar a la víctima, quienes quieran confesar pueden voltear 1 carta de Juicio para salvarse esta noche.',
    targetPrompt: 'Elijan a la víctima de esta noche:',
    next: 'Siguiente',
    reveal: 'Revelar',
    constableWaiting: (seconds) => `Narración en curso (${String(seconds)} s)`,
    constableAdvancing: (seconds) => `Avance en ${String(seconds)} s`
  },
  reveal: {
    title: (nightNumber) => `Amanecer · Noche ${String(nightNumber)}`,
    outcomeBadge: 'Resolución de la noche',
    noTarget: 'No se seleccionó víctima esta noche',
    fateLabel: 'Destino de la víctima',
    fateSavedBadge: 'Viva',
    fateDiedBadge: 'Eliminada',
    fateUnmarkedBadge: 'Sin marcar',
    markSaved: 'Se salva',
    markDied: 'Muere',
    rule1:
      'Si la víctima tiene el martillo del Alguacil, confesó esta noche o está en el Asilo, se salva.',
    rule2: 'Si muere, revela sus cartas de Juicio y pronuncia sus tres últimas palabras.',
    rule3:
      'Barajen el descarte junto con la carta de Noche al final del mazo antes de continuar.',
    continueToDay: 'Continuar al día'
  },
  village: {
    sceneLabel: 'Aldea de Salem 1692',
    emptySquare: 'La plaza de Salem aguarda a los aldeanos.',
    spriteAlive: 'vivo',
    spriteDead: 'eliminado',
    spriteBlackCatAria: ', portador del Gato Negro',
    blackCatBadge: 'Gato Negro',
    eliminatedStatus: 'Eliminado',
    statusAction: (name) => `Cambiar estado de ${name}`,
    statusTitle: (name) => `Estado de ${name}`,
    statusAlive: 'Viva',
    statusEliminated: 'Eliminada',
    startTransitionAria: 'Comienza la partida en Salem 1692',
    startTransitionBadge: 'El Alba se acerca',
    startTransitionSubtitle: 'El pueblo se reúne antes del Alba',
    startTransitionHint: 'Toca o pulsa Escape para continuar',
    victoryDialogTitle: '¿Quién ganó?',
    victoryDialogHint: 'Elige un bando para terminar la partida.',
    victoryChooseTown: 'El pueblo',
    victoryChooseWitches: 'Las brujas',
    villagersWinTitle: '¡Gana el pueblo!',
    villagersWinMessage: 'Salem se ha librado de las brujas.',
    witchesWinTitle: '¡Ganan las brujas!',
    witchesWinMessage: '¡Ay, si vieran sus caras! ¡Salem es nuestra!'
  },
  errors: {
    lobbyOnlyRegister: 'Solo puedes registrar jugadores en la sala inicial.',
    missingPlayerName: 'Ingresa el nombre del jugador.',
    missingCharacter: 'Elige un avatar.',
    maxPlayersReached: `El máximo es de ${String(MAX_PLAYERS)} jugadores.`,
    invalidCharacter: 'Avatar inválido.',
    characterAlreadyTaken: 'Ese avatar ya fue elegido.',
    lobbyOnlyChangeCharacter: 'Solo puedes cambiar avatares en la sala inicial.',
    invalidPlayerOrCharacter: 'Jugador o avatar inválido.',
    playerCountOutOfRange: `Se necesitan entre ${String(MIN_PLAYERS)} y ${String(MAX_PLAYERS)} jugadores para comenzar.`,
    dawnOnlyAfterGathering: 'El Alba solo puede iniciar después de reunir al pueblo.',
    dawnNotActive: 'El Alba no está activo.',
    nightOnlyFromDay: 'La noche solo puede iniciar desde el día.',
    targetOnlyDuringWitches: 'Solo puedes elegir a la víctima durante el turno de las brujas.',
    playerNotFound: 'Jugador no encontrado.',
    cannotTargetEliminated: 'No puedes elegir a un jugador eliminado.',
    noActiveNightStep: 'No hay un paso nocturno activo para avanzar.',
    selectWitchTargetBeforeContinue: 'Selecciona a la víctima de las brujas antes de continuar.',
    fateOnlyDuringReveal: 'Solo puedes marcar el destino durante la revelación.',
    noVictimToMark: 'No hay una víctima que marcar.',
    noActiveReveal: 'No hay una revelación activa.',
    markVictimFateBeforeContinue: 'Marca si la víctima se salva o muere antes de continuar.',
    victoryOnlyDuringDay: 'Solo puedes declarar la victoria durante el día.',
    statusOnlyAfterLobby:
      'Solo puedes cambiar el estado de los jugadores después de la sala inicial.'
  }
}
