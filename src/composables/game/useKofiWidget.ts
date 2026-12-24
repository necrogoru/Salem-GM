import { ref } from 'vue'
import { openKofiTipWidget } from '@/services/kofiWidgetService'

export function useKofiWidget() {
  const isOpening = ref(false)
  const hasError = ref(false)

  async function openKofiWidget(): Promise<boolean> {
    if (isOpening.value) return false
    hasError.value = false
    isOpening.value = true
    try {
      await openKofiTipWidget()
      return true
    } catch {
      hasError.value = true
      return false
    } finally {
      isOpening.value = false
    }
  }

  return { isOpening, hasError, openKofiWidget }
}
