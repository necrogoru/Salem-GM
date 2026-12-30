// Single-thread adaptation of the official TinyASR web worker (worker-src in
// https://github.com/dkaraush/tinyasr web/index.html), reduced to load/start/audio/stop.
const BEAM = 1

let x = null
let memory = null
let vad = null
let model = 0
let session = 0

const mem = () => new Uint8Array(memory.buffer)

function str(p) {
  if (!p) return ''
  const m = mem()
  let e = p
  while (m[e]) e++
  return new TextDecoder().decode(m.slice(p, e))
}

function put(b) {
  const p = x.tinyasr_alloc(b.length)
  mem().set(b, p)
  return [p, b.length]
}

function free([p, n]) {
  x.tinyasr_dealloc(p, n)
}

function withPcm(samples, fn) {
  const p = x.tinyasr_alloc(samples.length * 4)
  new Float32Array(memory.buffer, p, samples.length).set(samples)
  try {
    return fn(p)
  } finally {
    x.tinyasr_dealloc(p, samples.length * 4)
  }
}

function now() {
  return performance.now() / 1000
}

async function instantiate(buffer) {
  x = new WebAssembly.Instance(new WebAssembly.Module(buffer), { env: { now } }).exports
  memory = x.memory
}

function load(buffer) {
  const a = put(new Uint8Array(buffer))
  const v = put(vad)
  const err = x.tinyasr_alloc(256)
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256)
  free(a)
  free(v)
  const message = str(err)
  x.tinyasr_dealloc(err, 256)
  if (!m) throw new Error(message || 'could not load model')
  if (model) x.tinyasr_free(model)
  model = m
}

function freeSession() {
  if (!session) return
  x.tinyasr_session_free(session)
  session = 0
}

function start(lang) {
  freeSession()
  const l = put(new TextEncoder().encode(`${lang}\0`))
  const err = x.tinyasr_alloc(512)
  mem()[err] = 0
  const s = x.tinyasr_session_new(model, l[0], x.tinyasr_clock(), BEAM, 0, err, 512)
  const message = str(err)
  free(l)
  x.tinyasr_dealloc(err, 512)
  if (!s) throw new Error(message || 'could not start recognition')
  session = s
}

function push(samples) {
  if (!session) return
  const raw = withPcm(samples, p => x.tinyasr_session_push(session, p, samples.length))
  for (const event of JSON.parse(str(raw))) {
    if (event.type !== 'commit') continue
    const words = event.words.map(w => w.text)
    if (words.length) postMessage({ type: 'committed', words })
  }
}

function stop() {
  if (!session) return
  x.tinyasr_session_finish(session)
  freeSession()
}

onmessage = async ev => {
  const m = ev.data
  try {
    if (m.type === 'init') {
      vad = new Uint8Array(m.vad)
      await instantiate(m.wasm)
      postMessage({ type: 'ready' })
    } else if (m.type === 'load') {
      load(m.model)
      postMessage({ type: 'loaded' })
    } else if (m.type === 'start') {
      start(m.lang)
      postMessage({ type: 'started' })
    } else if (m.type === 'audio') {
      push(m.samples)
    } else if (m.type === 'stop') {
      stop()
      postMessage({ type: 'stopped' })
    }
  } catch (err) {
    postMessage({ type: 'error', message: String((err && err.stack) || err) })
  }
}
