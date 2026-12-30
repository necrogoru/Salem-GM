import type { ComputedRef, Ref, WritableComputedRef } from 'vue'

export type WitchVoiceStatus =
  | 'off'
  | 'loading'
  | 'ready'
  | 'starting'
  | 'listening'
  | 'cooldown'
  | 'paused'
  | 'fallback'

export type WitchVoiceError = 'unsupported' | 'microphone' | 'model'

export interface WitchVoiceExperiment {
  enabled: WritableComputedRef<boolean>
  status: Readonly<Ref<WitchVoiceStatus>>
  progress: Readonly<Ref<number | null>>
  error: Readonly<Ref<WitchVoiceError | null>>
  heard: Readonly<Ref<number>>
  target: Readonly<Ref<number>>
  word: ComputedRef<string>
}
