export interface MicrophoneCapture {
  stop: () => void
}

interface Capture {
  close: () => void
}

const TARGET_SAMPLE_RATE = 16000
const CHUNK_SAMPLES = 640
const SILENCE_CHECK_SAMPLES = 2 * TARGET_SAMPLE_RATE
const SILENCE_PEAK_THRESHOLD = 0.001
const PROCESSOR_NAME = 'tinyasr-resampler'
const RAW_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false
}

const WORKLET_SOURCE = `
class Resampler extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / ${String(TARGET_SAMPLE_RATE)}
    this.phase = 0
    this.prevInput = 0
    this.prevFiltered = 0
    this.output = []
  }

  process(inputs) {
    const channel = inputs[0][0]
    if (!channel) return true
    const ratio = this.ratio
    const length = channel.length
    const filtered = new Float32Array(length)
    for (let i = 0; i < length; i++) {
      const before = i > 0 ? channel[i - 1] : this.prevInput
      const current = channel[i]
      const after = i + 1 < length ? channel[i + 1] : channel[i]
      filtered[i] = ratio >= 2 ? (before + current + after) / 3 : current
    }
    let position = this.phase
    while (position < length - 1) {
      const index = Math.floor(position)
      const fraction = position - index
      const a = index < 0 ? this.prevFiltered : filtered[index]
      const b = filtered[index + 1]
      this.output.push(a + (b - a) * fraction)
      position += ratio
    }
    this.phase = position - length
    this.prevInput = channel[length - 1]
    this.prevFiltered = filtered[length - 1]
    while (this.output.length >= ${String(CHUNK_SAMPLES)}) {
      const chunk = Float32Array.from(this.output.slice(0, ${String(CHUNK_SAMPLES)}))
      this.output = this.output.slice(${String(CHUNK_SAMPLES)})
      this.port.postMessage(chunk, [chunk.buffer])
    }
    return true
  }
}

registerProcessor('${PROCESSOR_NAME}', Resampler)
`

function toError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason))
}

export function isMicrophoneSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const nav: { mediaDevices?: { getUserMedia?: unknown } } = navigator
  return (
    typeof nav.mediaDevices?.getUserMedia === 'function' &&
    typeof window.AudioContext === 'function' &&
    typeof window.AudioWorkletNode === 'function'
  )
}

async function openCapture(
  raw: boolean,
  onChunk: (samples: Float32Array) => void
): Promise<Capture> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: raw ? RAW_AUDIO_CONSTRAINTS : true
    })
  } catch (error) {
    throw toError(error)
  }
  const stopTracks = (): void => {
    for (const track of stream.getTracks()) track.stop()
  }
  let context: AudioContext | null = null
  let close: (() => void) | null = null

  try {
    const ctx = new AudioContext()
    context = ctx
    const workletUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }))
    try {
      await ctx.audioWorklet.addModule(workletUrl)
    } finally {
      URL.revokeObjectURL(workletUrl)
    }
    const source = ctx.createMediaStreamSource(stream)
    const node = new AudioWorkletNode(ctx, PROCESSOR_NAME)
    let closed = false
    const handleMessage = (event: MessageEvent<Float32Array>): void => {
      if (!closed) onChunk(event.data)
    }
    close = (): void => {
      if (closed) return
      closed = true
      node.port.removeEventListener('message', handleMessage)
      source.disconnect()
      node.disconnect()
      stopTracks()
      void ctx.close().catch(() => undefined)
    }
    node.port.addEventListener('message', handleMessage)
    node.port.start()
    source.connect(node)
    if (ctx.state === 'suspended') await ctx.resume()
    return { close }
  } catch (error) {
    if (close) {
      close()
    } else {
      stopTracks()
      if (context) void context.close().catch(() => undefined)
    }
    throw toError(error)
  }
}

export async function startMicrophone(
  onChunk: (samples: Float32Array) => void
): Promise<MicrophoneCapture> {
  if (!isMicrophoneSupported()) {
    throw new Error('Microphone is not supported')
  }

  let stopped = false
  let raw = true
  let heard = 0
  let peak = 0
  let capture: Capture | null = null

  const handleChunk = (samples: Float32Array): void => {
    if (stopped) return
    if (raw) {
      for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample))
      }
      heard += samples.length
      if (heard >= SILENCE_CHECK_SAMPLES && peak < SILENCE_PEAK_THRESHOLD) {
        raw = false
        heard = 0
        peak = 0
        const previous = capture
        void openCapture(false, handleChunk)
          .then((next) => {
            if (stopped) {
              next.close()
              return
            }
            capture = next
            previous?.close()
          })
          .catch(() => undefined)
      }
    }
    onChunk(samples)
  }

  capture = await openCapture(true, handleChunk)

  return {
    stop: () => {
      if (stopped) return
      stopped = true
      capture?.close()
      capture = null
    }
  }
}
