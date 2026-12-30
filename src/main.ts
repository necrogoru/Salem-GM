import { startLobby } from '@/composables/game/startup'
import { registerPwa } from '@/services/pwaService'
import '@/styles/sal-tokens.css'
import '@/styles/loading.css'

void startLobby().then(() => registerPwa())
