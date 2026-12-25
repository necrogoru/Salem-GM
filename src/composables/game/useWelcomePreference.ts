import { computed, getCurrentInstance, onMounted, ref } from 'vue'

const STORAGE_KEY = 'salem-welcome-next-game'

function readPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true
    return localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

export function useWelcomePreference() {
  const enabled = ref(true)
  const welcomeEnabled = computed({
    get: () => enabled.value,
    set: (value: boolean) => {
      enabled.value = value
      try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(STORAGE_KEY, String(value))
      } catch {
        // Keep the preference in memory when storage is unavailable.
      }
    }
  })

  if (getCurrentInstance()) {
    onMounted(() => {
      enabled.value = readPreference()
    })
  } else {
    enabled.value = readPreference()
  }

  return { welcomeEnabled }
}
