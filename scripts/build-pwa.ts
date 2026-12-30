import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'

type PrecacheKind = 'document' | 'manifest' | 'script' | 'style' | 'image' | 'audio'

interface PrecacheEntry {
  url: string
  kind: PrecacheKind
  integrity: string
}

interface DistEntry {
  file: string
  url: string
  kind: PrecacheKind
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const WORKER_SOURCE = path.join(ROOT, 'src', 'pwa', 'serviceWorker.ts')
const WORKER_OUTPUT = path.join(DIST, 'sw.js')
const RELEASE_PLACEHOLDER = '\'__PWA_RELEASE__\''
const PRECACHE_DECLARATION = 'const PRECACHE = [];'

const DOCUMENT_FILES: Record<string, string> = {
  'index.html': '/',
  'es/index.html': '/es/',
  'de/index.html': '/de/'
}
const ASSET_DIRECTORIES = ['assets', 'audio', 'icons']
const ROOT_ASSETS: { file: string; kind: PrecacheKind }[] = [
  { file: 'manifest.webmanifest', kind: 'manifest' },
  { file: 'moon.svg', kind: 'image' },
  { file: 'favicon.ico', kind: 'image' }
]
const EXTENSION_KINDS = new Map<string, PrecacheKind>([
  ['.js', 'script'],
  ['.css', 'style'],
  ['.png', 'image'],
  ['.svg', 'image'],
  ['.webp', 'image'],
  ['.jpg', 'image'],
  ['.jpeg', 'image'],
  ['.gif', 'image'],
  ['.avif', 'image'],
  ['.ico', 'image'],
  ['.mp3', 'audio'],
  ['.m4a', 'audio']
])

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const sorted = entries.toSorted((first, second) => first.name.localeCompare(second.name))
  const nested = await Promise.all(
    sorted.map(async (entry) => {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) return listFiles(fullPath)
      return entry.isFile() ? [fullPath] : []
    })
  )
  return nested.flat()
}

function toUrl(file: string): string {
  return `/${path.relative(DIST, file).split(path.sep).join('/')}`
}

function kindFor(file: string): PrecacheKind {
  const kind = EXTENSION_KINDS.get(path.extname(file).toLowerCase())
  if (!kind) throw new Error(`Unsupported precache asset: ${toUrl(file)}`)
  return kind
}

async function collectEntries(): Promise<DistEntry[]> {
  const entries: DistEntry[] = []

  for (const [file, url] of Object.entries(DOCUMENT_FILES)) {
    entries.push({ file: path.join(DIST, file), url, kind: 'document' })
  }
  for (const directory of ASSET_DIRECTORIES) {
    for (const file of await listFiles(path.join(DIST, directory))) {
      entries.push({ file, url: toUrl(file), kind: kindFor(file) })
    }
  }
  for (const { file, kind } of ROOT_ASSETS) {
    entries.push({ file: path.join(DIST, file), url: `/${file}`, kind })
  }

  return entries.toSorted((first, second) => first.url.localeCompare(second.url))
}

async function buildWorker(): Promise<void> {
  const distEntries = await collectEntries()
  const contents = new Map<string, Buffer>()
  for (const entry of distEntries) {
    contents.set(entry.url, await readFile(entry.file))
  }

  const source = await readFile(WORKER_SOURCE, 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      removeComments: false
    }
  }).outputText
  if (!transpiled.includes(RELEASE_PLACEHOLDER) || !transpiled.includes(PRECACHE_DECLARATION)) {
    throw new Error('Service worker source is missing its release or precache placeholder')
  }

  const hash = createHash('sha256').update(transpiled)
  const entries: PrecacheEntry[] = []
  for (const entry of distEntries) {
    const content = contents.get(entry.url)
    if (!content) throw new Error(`Missing precache content for ${entry.url}`)
    const integrity = `sha256-${createHash('sha256').update(content).digest('base64')}`
    hash.update(entry.url).update('\0').update(entry.kind).update('\0').update(integrity).update('\0')
    entries.push({ url: entry.url, kind: entry.kind, integrity })
  }
  const release = hash.digest('hex').slice(0, 16)
  const code = transpiled
    .replace(RELEASE_PLACEHOLDER, JSON.stringify(release))
    .replace(PRECACHE_DECLARATION, `const PRECACHE = ${JSON.stringify(entries)};`)

  await writeFile(WORKER_OUTPUT, code)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await buildWorker()
}
