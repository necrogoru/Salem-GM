import { onMounted, onScopeDispose, watch, type Ref } from 'vue'
import { playSfx } from '@/services/audioService'
import { useGameStore } from '@/stores/gameStore'

const MIN_LAUGH_DELAY_MS = 120_000
const MAX_LAUGH_DELAY_MS = 300_000

export function useWitchLaughter(muted: Readonly<Ref<boolean>>): void {
  const store = useGameStore()
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopLaugh: (() => void) | undefined
  let stopWatch: (() => void) | undefined

  function schedule(): void {
    const delay = MIN_LAUGH_DELAY_MS + Math.random() * (MAX_LAUGH_DELAY_MS - MIN_LAUGH_DELAY_MS)
    timer = setTimeout(() => {
      stopLaugh = playSfx('witch-laugh')
      schedule()
    }, delay)
  }

  function cancel(): void {
    clearTimeout(timer)
    stopLaugh?.()
  }

  onMounted(() => {
    stopWatch = watch(
      () => store.phase === 'day' && !muted.value,
      (isAudibleDay) => {
        cancel()
        if (isAudibleDay) schedule()
      },
      { immediate: true }
    )
  })

  onScopeDispose(() => {
    stopWatch?.()
    cancel()
  })
}
