import { onMounted, onScopeDispose, ref } from 'vue'
import {
  enterFullscreen,
  exitFullscreen,
  isFullscreenActive,
  isFullscreenSupported
} from '@/services/fullscreenService'

export function useFullscreen() {
  const isSupported = ref(false)
  const isFullscreen = ref(false)
  let listening = false

  function syncFullscreen(): void {
    isFullscreen.value = isFullscreenActive()
  }

  async function toggleFullscreen(): Promise<void> {
    if (isFullscreen.value) {
      await exitFullscreen()
    } else {
      await enterFullscreen()
    }
    syncFullscreen()
  }

  onMounted(() => {
    isFullscreen.value = isFullscreenActive()
    isSupported.value = isFullscreenSupported()
    if (isSupported.value && typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', syncFullscreen)
      listening = true
    }
  })

  onScopeDispose(() => {
    if (listening && typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', syncFullscreen)
    }
    listening = false
  })

  return {
    isFullscreen,
    isSupported,
    toggleFullscreen
  }
}
