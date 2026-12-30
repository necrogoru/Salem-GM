import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'
import { isMicrophoneSupported, startMicrophone } from '@/services/microphoneService'

class MockSourceNode {
  connect = vi.fn<(destination: unknown) => void>()
  disconnect = vi.fn<() => void>()
}

class MockMessagePort {
  handlers = new Set<(event: { data: Float32Array }) => void>()
  start = vi.fn<() => void>()

  addEventListener(_type: string, handler: (event: { data: Float32Array }) => void): void {
    this.handlers.add(handler)
  }

  removeEventListener(_type: string, handler: (event: { data: Float32Array }) => void): void {
    this.handlers.delete(handler)
  }

  emit(samples: Float32Array): void {
    for (const handler of this.handlers) handler({ data: samples })
  }
}

class MockAudioWorkletNode {
  static instances: MockAudioWorkletNode[] = []
  port = new MockMessagePort()
  connect = vi.fn<(destination?: unknown) => void>()
  disconnect = vi.fn<() => void>()

  constructor(_context: unknown, _name: string) {
    MockAudioWorkletNode.instances.push(this)
  }

  send(samples: Float32Array): void {
    this.port.emit(samples)
  }
}

class MockAudioContext {
  static instances: MockAudioContext[] = []
  static failAddModule = false
  static failResume = false

  options: object | undefined
  state: 'running' | 'suspended' = 'suspended'
  sources: MockSourceNode[] = []
  audioWorklet: { addModule: Mock<(url: string) => Promise<void>> }
  close = vi.fn<() => Promise<void>>(() => Promise.resolve())
  resume = vi.fn<() => Promise<void>>(() => {
    if (MockAudioContext.failResume) return Promise.reject(new Error('Resume failed'))
    this.state = 'running'
    return Promise.resolve()
  })

  constructor(options?: object) {
    this.options = options
    this.audioWorklet = {
      addModule: vi.fn<(url: string) => Promise<void>>(() =>
        MockAudioContext.failAddModule
          ? Promise.reject(new Error('Worklet failed'))
          : Promise.resolve()
      )
    }
    MockAudioContext.instances.push(this)
  }

  createMediaStreamSource(_stream: unknown): MockSourceNode {
    const source = new MockSourceNode()
    this.sources.push(source)
    return source
  }
}

interface MockStream {
  tracks: { stop: Mock<() => void> }[]
  stream: object
}

function createStream(): MockStream {
  const tracks = [{ stop: vi.fn<() => void>() }]
  const stream = {
    getTracks: () => tracks
  }
  return { tracks, stream }
}

function contextAt(index: number): MockAudioContext {
  const context = MockAudioContext.instances[index]
  if (!context) throw new Error(`Expected AudioContext instance ${String(index)}`)
  return context
}

function nodeAt(index: number): MockAudioWorkletNode {
  const node = MockAudioWorkletNode.instances[index]
  if (!node) throw new Error(`Expected AudioWorkletNode instance ${String(index)}`)
  return node
}

function trackAt(stream: MockStream, index = 0): { stop: Mock<() => void> } {
  const track = stream.tracks[index]
  if (!track) throw new Error(`Expected track ${String(index)}`)
  return track
}

function chunkAt(chunks: Float32Array[], index: number): Float32Array {
  const chunk = chunks[index]
  if (!chunk) throw new Error(`Expected chunk ${String(index)}`)
  return chunk
}

function createResampler(source: string, sampleRate: number) {
  const chunks: Float32Array[] = []
  type Processor = { process: (inputs: Float32Array[][]) => boolean }
  let ProcessorClass: (new () => Processor) | undefined

  class FakeAudioWorkletProcessor {
    port = {
      postMessage: (samples: Float32Array) => {
        chunks.push(samples)
      }
    }
  }

  const registerProcessor = (_name: string, processor: new () => Processor) => {
    ProcessorClass = processor
  }

  runInNewContext(source, {
    AudioWorkletProcessor: FakeAudioWorkletProcessor,
    registerProcessor,
    sampleRate,
    Float32Array
  })

  if (!ProcessorClass) throw new Error('Expected the worklet to register a processor')
  const processor = new ProcessorClass()
  return {
    chunks,
    process: (input: Float32Array) => processor.process([[input]])
  }
}

describe('microphoneService', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
  let getUserMedia = vi.fn<(constraints?: unknown) => Promise<object>>()
  let revokeObjectURL = vi.fn<(url: string) => void>()
  let blobs: Blob[] = []

  function queueStream(): MockStream {
    const result = createStream()
    getUserMedia.mockResolvedValueOnce(result.stream)
    return result
  }

  async function readWorkletSource(): Promise<string> {
    const blob = blobs[0]
    if (!blob) throw new Error('Expected the service to create a worklet blob')
    return blob.text()
  }

  beforeEach(() => {
    MockAudioContext.instances = []
    MockAudioContext.failAddModule = false
    MockAudioContext.failResume = false
    MockAudioWorkletNode.instances = []
    blobs = []
    getUserMedia = vi.fn<(constraints?: unknown) => Promise<object>>()
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia }
    })
    const createObjectURL = vi.fn<(blob: Blob) => string>((blob) => {
      blobs.push(blob)
      return `blob:mock-${String(blobs.length)}`
    })
    revokeObjectURL = vi.fn<(url: string) => void>()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL
    })
    vi.stubGlobal('AudioContext', MockAudioContext)
    vi.stubGlobal('AudioWorkletNode', MockAudioWorkletNode)
  })

  afterEach(() => {
    if (originalMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices)
    } else {
      Reflect.deleteProperty(navigator, 'mediaDevices')
    }
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL)
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL)
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('requires getUserMedia, AudioContext and AudioWorkletNode', async () => {
    expect(isMicrophoneSupported()).toBe(true)

    vi.stubGlobal('AudioWorkletNode', undefined)
    expect(isMicrophoneSupported()).toBe(false)
    vi.stubGlobal('AudioWorkletNode', MockAudioWorkletNode)

    vi.stubGlobal('AudioContext', undefined)
    expect(isMicrophoneSupported()).toBe(false)
    vi.stubGlobal('AudioContext', MockAudioContext)

    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    expect(isMicrophoneSupported()).toBe(false)

    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {} })
    expect(isMicrophoneSupported()).toBe(false)

    const onChunk = vi.fn<(samples: Float32Array) => void>()
    await expect(startMicrophone(onChunk)).rejects.toThrow(Error)
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('opens raw capture, resumes the context and delivers chunks until stopped', async () => {
    const stream = queueStream()
    const onChunk = vi.fn<(samples: Float32Array) => void>()

    const capture = await startMicrophone(onChunk)

    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    })
    expect(MockAudioContext.instances).toHaveLength(1)
    const context = contextAt(0)
    expect(context.options).toBeUndefined()
    expect(context.sources).toHaveLength(1)
    const source = context.sources[0]
    const node = nodeAt(0)
    expect(context.audioWorklet.addModule).toHaveBeenCalledWith('blob:mock-1')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-1')
    expect(source?.connect).toHaveBeenCalledWith(node)
    expect(node.port.start).toHaveBeenCalledTimes(1)
    expect(context.resume).toHaveBeenCalledTimes(1)
    expect(trackAt(stream).stop).not.toHaveBeenCalled()

    const chunk = new Float32Array(640).fill(0.25)
    node.send(chunk)
    expect(onChunk).toHaveBeenCalledTimes(1)
    expect(onChunk).toHaveBeenCalledWith(chunk)

    const [handler] = node.port.handlers
    capture.stop()
    capture.stop()

    expect(trackAt(stream).stop).toHaveBeenCalledTimes(1)
    expect(context.close).toHaveBeenCalledTimes(1)
    expect(source?.disconnect).toHaveBeenCalledTimes(1)
    expect(node.disconnect).toHaveBeenCalledTimes(1)
    expect(node.port.handlers.size).toBe(0)

    handler?.({ data: new Float32Array(640).fill(0.5) })
    expect(onChunk).toHaveBeenCalledTimes(1)
  })

  it('resamples to 16 kHz with a 3-tap average and linear interpolation in 640-sample chunks', async () => {
    queueStream()
    await startMicrophone(vi.fn<(samples: Float32Array) => void>())
    const source = await readWorkletSource()

    const downsampled = createResampler(source, 48000)
    for (let block = 0; block < 30; block++) {
      downsampled.process(new Float32Array(128).fill(0.5))
    }
    expect(downsampled.chunks).toHaveLength(2)
    for (const chunk of downsampled.chunks) {
      expect(chunk).toBeInstanceOf(Float32Array)
      expect(chunk).toHaveLength(640)
    }
    const secondChunk = chunkAt(downsampled.chunks, 1)
    expect(secondChunk.every((sample) => sample === 0.5)).toBe(true)

    const interpolated = createResampler(source, 24000)
    let value = 0
    for (let block = 0; block < 8; block++) {
      const input = new Float32Array(128)
      for (let index = 0; index < input.length; index++) input[index] = value++
      interpolated.process(input)
    }
    expect(interpolated.chunks).toHaveLength(1)
    const interpolatedChunk = chunkAt(interpolated.chunks, 0)
    for (const [index, sample] of interpolatedChunk.entries()) {
      expect(sample).toBeCloseTo(index * 1.5, 5)
    }

    const averaged = createResampler(source, 48000)
    for (let block = 0; block < 15; block++) {
      const input = new Float32Array(128)
      for (let index = 0; index < input.length; index++) {
        input[index] = (block * 128 + index) % 2 === 0 ? 1 : -1
      }
      averaged.process(input)
    }
    expect(averaged.chunks).toHaveLength(1)
    const averagedChunk = chunkAt(averaged.chunks, 0)
    expect(averagedChunk[0]).toBe(0)
    expect(
      averagedChunk.slice(1).every((sample) => Math.abs(Math.abs(sample) - 1 / 3) < 1e-6)
    ).toBe(true)
  })

  it('reopens once with browser processing after 2 s of near-silent raw audio', async () => {
    const raw = queueStream()
    const processed = createStream()
    let resolveStream: ((stream: object) => void) | undefined
    getUserMedia.mockImplementationOnce(() => new Promise((resolve) => {
      resolveStream = resolve
    }))
    const onChunk = vi.fn<(samples: Float32Array) => void>()
    const capture = await startMicrophone(onChunk)
    const rawContext = contextAt(0)
    const rawNode = nodeAt(0)
    const [rawHandler] = rawNode.port.handlers
    const quiet = new Float32Array(640).fill(0.0005)

    for (let index = 0; index < 49; index++) rawNode.send(quiet)
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(onChunk).toHaveBeenCalledTimes(49)

    rawNode.send(quiet)
    expect(onChunk).toHaveBeenCalledTimes(50)
    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(getUserMedia.mock.calls[1]?.[0]).toEqual({ audio: true })
    expect(trackAt(raw).stop).not.toHaveBeenCalled()
    expect(rawContext.close).not.toHaveBeenCalled()

    rawNode.send(quiet)
    expect(onChunk).toHaveBeenCalledTimes(51)

    resolveStream?.(processed.stream)
    await vi.waitFor(() => {
      expect(MockAudioWorkletNode.instances).toHaveLength(2)
      expect(trackAt(raw).stop).toHaveBeenCalledTimes(1)
    })
    expect(rawContext.close).toHaveBeenCalledTimes(1)
    const processedContext = contextAt(1)
    const processedNode = nodeAt(1)
    const loud = new Float32Array(640).fill(0.5)
    processedNode.send(loud)
    expect(onChunk).toHaveBeenLastCalledWith(loud)
    expect(onChunk).toHaveBeenCalledTimes(52)

    rawHandler?.({ data: quiet })
    expect(onChunk).toHaveBeenCalledTimes(52)

    for (let index = 0; index < 60; index++) processedNode.send(quiet)
    expect(getUserMedia).toHaveBeenCalledTimes(2)

    capture.stop()
    capture.stop()
    expect(trackAt(processed).stop).toHaveBeenCalledTimes(1)
    expect(processedContext.close).toHaveBeenCalledTimes(1)
  })

  it('keeps the raw capture when the processing retry is denied', async () => {
    const raw = queueStream()
    getUserMedia.mockRejectedValueOnce(new Error('Retry denied'))
    const onChunk = vi.fn<(samples: Float32Array) => void>()
    const capture = await startMicrophone(onChunk)
    const rawContext = contextAt(0)
    const rawNode = nodeAt(0)

    for (let index = 0; index < 50; index++) rawNode.send(new Float32Array(640))
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(MockAudioContext.instances).toHaveLength(1)
    expect(MockAudioWorkletNode.instances).toHaveLength(1)
    expect(trackAt(raw).stop).not.toHaveBeenCalled()
    expect(rawContext.close).not.toHaveBeenCalled()

    const loud = new Float32Array(640).fill(0.5)
    rawNode.send(loud)
    expect(onChunk).toHaveBeenLastCalledWith(loud)

    for (let index = 0; index < 60; index++) rawNode.send(new Float32Array(640))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(getUserMedia).toHaveBeenCalledTimes(2)

    capture.stop()
    capture.stop()
    expect(trackAt(raw).stop).toHaveBeenCalledTimes(1)
    expect(rawContext.close).toHaveBeenCalledTimes(1)
    expect(rawNode.port.handlers.size).toBe(0)
  })

  it('closes the failed processing capture and keeps the raw capture', async () => {
    const raw = queueStream()
    const processed = queueStream()
    const onChunk = vi.fn<(samples: Float32Array) => void>()
    const capture = await startMicrophone(onChunk)
    const rawContext = contextAt(0)
    const rawNode = nodeAt(0)
    MockAudioContext.failAddModule = true

    for (let index = 0; index < 50; index++) rawNode.send(new Float32Array(640))
    await vi.waitFor(() => {
      expect(trackAt(processed).stop).toHaveBeenCalledTimes(1)
    })

    expect(contextAt(1).close).toHaveBeenCalledTimes(1)
    expect(trackAt(raw).stop).not.toHaveBeenCalled()
    expect(rawContext.close).not.toHaveBeenCalled()

    const loud = new Float32Array(640).fill(0.5)
    rawNode.send(loud)
    expect(onChunk).toHaveBeenLastCalledWith(loud)

    capture.stop()
    expect(trackAt(raw).stop).toHaveBeenCalledTimes(1)
    expect(rawContext.close).toHaveBeenCalledTimes(1)
  })

  it('keeps raw capture when the first 2 s are audible', async () => {
    queueStream()
    const onChunk = vi.fn<(samples: Float32Array) => void>()
    const capture = await startMicrophone(onChunk)
    const node = nodeAt(0)

    for (let index = 0; index < 50; index++) {
      node.send(new Float32Array(640).fill(0.001))
    }
    await Promise.resolve()
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(MockAudioWorkletNode.instances).toHaveLength(1)

    capture.stop()
  })

  it('closes a retry capture that finishes after stop', async () => {
    const raw = queueStream()
    const processed = createStream()
    let resolveStream: ((stream: object) => void) | undefined
    getUserMedia.mockImplementationOnce(() => new Promise((resolve) => {
      resolveStream = resolve
    }))
    const onChunk = vi.fn<(samples: Float32Array) => void>()
    const capture = await startMicrophone(onChunk)
    const rawNode = nodeAt(0)

    for (let index = 0; index < 50; index++) rawNode.send(new Float32Array(640))
    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(resolveStream).toBeDefined()

    capture.stop()
    resolveStream?.(processed.stream)

    await vi.waitFor(() => {
      expect(trackAt(processed).stop).toHaveBeenCalledTimes(1)
    })
    expect(contextAt(1).close).toHaveBeenCalledTimes(1)
    expect(nodeAt(1).port.handlers.size).toBe(0)
    expect(trackAt(raw).stop).toHaveBeenCalledTimes(1)
    expect(onChunk).toHaveBeenCalledTimes(50)
  })

  it('rejects with an Error when getUserMedia fails', async () => {
    getUserMedia.mockRejectedValueOnce(new Error('Permission denied'))
    await expect(startMicrophone(vi.fn())).rejects.toThrow('Permission denied')
    expect(MockAudioContext.instances).toHaveLength(0)

    getUserMedia.mockRejectedValueOnce('Denied')
    const error: unknown = await startMicrophone(vi.fn()).catch((reason: unknown) => reason)
    if (!(error instanceof Error)) throw new Error('Expected an Error rejection')
    expect(error.message).toBe('Denied')
  })

  it('cleans up the stream and context when worklet setup fails', async () => {
    MockAudioContext.failAddModule = true
    const stream = queueStream()

    await expect(startMicrophone(vi.fn())).rejects.toThrow('Worklet failed')

    expect(trackAt(stream).stop).toHaveBeenCalledTimes(1)
    expect(contextAt(0).close).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-1')
  })

  it('cleans up and delivers no chunks when resuming the context fails', async () => {
    MockAudioContext.failResume = true
    const stream = queueStream()
    const onChunk = vi.fn<(samples: Float32Array) => void>()

    await expect(startMicrophone(onChunk)).rejects.toThrow('Resume failed')

    const context = contextAt(0)
    const node = nodeAt(0)
    expect(trackAt(stream).stop).toHaveBeenCalledTimes(1)
    expect(context.close).toHaveBeenCalledTimes(1)
    expect(node.port.handlers.size).toBe(0)
    node.send(new Float32Array(640))
    expect(onChunk).not.toHaveBeenCalled()
  })
})
