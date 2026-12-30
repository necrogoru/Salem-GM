(() => {
  type PrecacheKind = 'document' | 'manifest' | 'script' | 'style' | 'image' | 'audio'

  interface PrecacheEntry {
    url: string
    kind: PrecacheKind
    integrity: string
  }

  interface PwaExtendableEvent extends Event {
    waitUntil(promise: Promise<unknown>): void
  }

  interface PwaFetchEvent extends Event {
    readonly request: Request
    respondWith(response: Promise<Response> | Response): void
  }

  interface PwaMessageEvent extends Event {
    readonly data: unknown
  }

  interface PwaLockManager {
    request<T>(
      name: string,
      options: { readonly ifAvailable?: boolean },
      callback: (lock: unknown) => Promise<T> | T
    ): Promise<T>
  }

  interface PwaWorkerScope {
    readonly caches: CacheStorage
    readonly clients: { claim(): Promise<void> }
    readonly navigator?: { readonly locks?: PwaLockManager }
    readonly registration?: {
      readonly installing: unknown
      readonly waiting: unknown
    }
    readonly skipWaiting: () => Promise<void>
    addEventListener(
      type: 'install' | 'activate',
      listener: (event: PwaExtendableEvent) => void
    ): void
    addEventListener(type: 'fetch', listener: (event: PwaFetchEvent) => void): void
    addEventListener(type: 'message', listener: (event: PwaMessageEvent) => void): void
  }

  interface ByteRange {
    start: number
    end: number
  }

  const CACHE_PREFIX = 'salem-pwa-'
  const CACHE_LOCK_NAME = `${CACHE_PREFIX}cache`
  const RELEASE = '__PWA_RELEASE__'
  const PRECACHE: readonly PrecacheEntry[] = []
  const CACHE_NAME = `${CACHE_PREFIX}${RELEASE}`
  const STAGING_CACHE_NAME = `${CACHE_PREFIX}staging-${RELEASE}`
  const COMPLETE_MARKER = '/__salem-pwa-complete__'
  const scope = self as unknown as PwaWorkerScope

  const NAVIGATION_ALIASES: Readonly<Record<string, string>> = {
    '/': '/',
    '/index.html': '/',
    '/es': '/es/',
    '/es/': '/es/',
    '/es/index.html': '/es/',
    '/de': '/de/',
    '/de/': '/de/',
    '/de/index.html': '/de/'
  }
  const KNOWN_ASSETS = new Set(
    PRECACHE.filter((entry) => entry.kind !== 'document').map((entry) => entry.url)
  )
  const AUDIO_ASSETS = new Set(
    PRECACHE.filter((entry) => entry.kind === 'audio').map((entry) => entry.url)
  )
  const ACCEPTED_MEDIA_TYPES: Readonly<Record<PrecacheKind, readonly string[]>> = {
    document: ['text/html'],
    manifest: ['application/manifest+json', 'application/json'],
    script: ['text/javascript', 'application/javascript', 'application/x-javascript'],
    style: ['text/css'],
    image: ['image/'],
    audio: ['audio/']
  }

  function mediaType(response: Response): string {
    return (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  }

  function isValidResponse(entry: PrecacheEntry, response: Response): boolean {
    if (!response.ok || response.status !== 200 || response.redirected) return false
    const type = mediaType(response)
    return ACCEPTED_MEDIA_TYPES[entry.kind].some((accepted) =>
      accepted.endsWith('/') ? type.startsWith(accepted) : type === accepted
    )
  }

  function bufferToBase64(buffer: ArrayBuffer): string {
    let binary = ''
    for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte)
    return btoa(binary)
  }

  async function matchesIntegrity(expected: string, body: ArrayBuffer): Promise<boolean> {
    const digest = await crypto.subtle.digest('SHA-256', body)
    return `sha256-${bufferToBase64(digest)}` === expected
  }

  async function fetchEntry(entry: PrecacheEntry): Promise<Response> {
    const response = await fetch(entry.url, { cache: 'reload', redirect: 'error' })
    if (!isValidResponse(entry, response)) {
      throw new Error(`Invalid precache response for ${entry.url}`)
    }
    const body = await response.arrayBuffer()
    if (!(await matchesIntegrity(entry.integrity, body))) {
      throw new Error(`Integrity mismatch for ${entry.url}`)
    }
    const encoding = response.headers.get('content-encoding')?.trim().toLowerCase() ?? ''
    const isEncoded = encoding !== '' && encoding !== 'identity'
    const headers = new Headers(response.headers)
    headers.delete('Content-Encoding')
    if (isEncoded) {
      // Decoded bytes no longer match the origin's representation validators.
      headers.delete('ETag')
      headers.delete('Last-Modified')
    }
    headers.set('Content-Length', String(body.byteLength))
    if (entry.kind === 'audio') headers.set('Accept-Ranges', 'bytes')
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers
    })
  }

  function completionMarker(): Response {
    return new Response(RELEASE, { headers: { 'Content-Type': 'text/plain' } })
  }

  async function isCompleteCache(cache: Cache): Promise<boolean> {
    const marker = await cache.match(COMPLETE_MARKER)
    if (!marker) return false
    return await marker.text() === RELEASE
  }

  async function hasCompleteInstall(cacheName: string): Promise<boolean> {
    try {
      if (!(await scope.caches.has(cacheName))) return false
      return await isCompleteCache(await scope.caches.open(cacheName))
    } catch {
      return false
    }
  }

  async function cacheExists(cacheName: string): Promise<boolean> {
    try {
      return await scope.caches.has(cacheName)
    } catch {
      return true
    }
  }

  async function populateStaging(staging: Cache): Promise<void> {
    for (const entry of PRECACHE) {
      await staging.put(entry.url, await fetchEntry(entry))
    }
    await staging.put(COMPLETE_MARKER, completionMarker())
  }

  async function promoteStaging(staging: Cache): Promise<void> {
    const target = await scope.caches.open(CACHE_NAME)
    if (await isCompleteCache(target)) return
    for (const entry of PRECACHE) {
      const response = await staging.match(entry.url)
      if (!response) throw new Error(`Missing staged asset: ${entry.url}`)
      await target.put(entry.url, response)
    }
    const marker = await staging.match(COMPLETE_MARKER)
    if (!marker) throw new Error('Missing staging completion marker')
    await target.put(COMPLETE_MARKER, marker)
  }

  async function precache(): Promise<void> {
    if (await hasCompleteInstall(CACHE_NAME)) return
    const canonicalExisted = await cacheExists(CACHE_NAME)
    await scope.caches.delete(STAGING_CACHE_NAME)
    const staging = await scope.caches.open(STAGING_CACHE_NAME)
    try {
      await populateStaging(staging)
      await promoteStaging(staging)
      await scope.caches.delete(STAGING_CACHE_NAME)
    } catch (error) {
      await scope.caches.delete(STAGING_CACHE_NAME).catch(() => false)
      if (!canonicalExisted && !(await hasCompleteInstall(CACHE_NAME))) {
        await scope.caches.delete(CACHE_NAME).catch(() => false)
      }
      throw error
    }
  }

  async function pruneCaches(): Promise<void> {
    const keys = await scope.caches.keys()
    const currentIndex = keys.indexOf(CACHE_NAME)
    if (currentIndex === -1) return
    // CacheStorage.keys() is creation order; newer entries may belong to an installing release.
    const obsolete = keys
      .slice(0, currentIndex)
      .filter((key) => key.startsWith(CACHE_PREFIX))
    await Promise.all(obsolete.map((key) => scope.caches.delete(key)))
  }

  async function installRelease(): Promise<void> {
    const locks = scope.navigator?.locks
    if (!locks) return precache()
    return locks.request(CACHE_LOCK_NAME, {}, () => precache())
  }

  async function cleanUp(): Promise<void> {
    const locks = scope.navigator?.locks
    if (locks) {
      try {
        await locks.request(CACHE_LOCK_NAME, { ifAvailable: true }, async (lock) => {
          if (!lock || scope.registration?.installing || scope.registration?.waiting) return
          await pruneCaches()
        })
      } catch {
        // Pruning is optional; a lock failure must not block activation or risk a ready release.
      }
    }
    await scope.clients.claim()
  }

  function parseRange(header: string, total: number): ByteRange | 'unsatisfiable' | null {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
    if (!match) return null
    const startText = match[1] ?? ''
    const endText = match[2] ?? ''
    if ((startText === '' && endText === '') || total === 0) return 'unsatisfiable'

    if (startText === '') {
      const suffixLength = Number(endText)
      if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'unsatisfiable'
      return { start: Math.max(0, total - suffixLength), end: total - 1 }
    }

    const start = Number(startText)
    if (!Number.isSafeInteger(start) || start >= total) return 'unsatisfiable'
    if (endText === '') return { start, end: total - 1 }

    const end = Number(endText)
    if (!Number.isSafeInteger(end) || end < start) return 'unsatisfiable'
    return { start, end: Math.min(end, total - 1) }
  }

  async function serveRange(cached: Response, rangeHeader: string): Promise<Response> {
    const body = await cached.arrayBuffer()
    const total = body.byteLength
    const range = parseRange(rangeHeader, total)

    if (range === null) {
      return new Response(body, {
        status: cached.status,
        statusText: cached.statusText,
        headers: cached.headers
      })
    }
    if (range === 'unsatisfiable') {
      return new Response(null, {
        status: 416,
        statusText: 'Range Not Satisfiable',
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes */${String(total)}`
        }
      })
    }

    const headers = new Headers(cached.headers)
    headers.delete('Content-Encoding')
    headers.set('Accept-Ranges', 'bytes')
    headers.set(
      'Content-Range',
      `bytes ${String(range.start)}-${String(range.end)}/${String(total)}`
    )
    headers.set('Content-Length', String(range.end - range.start + 1))
    return new Response(body.slice(range.start, range.end + 1), {
      status: 206,
      statusText: 'Partial Content',
      headers
    })
  }

  function ifRangeMatches(cached: Response, ifRange: string | null): boolean {
    if (!ifRange) return true
    const validator = ifRange.trim()
    const etag = cached.headers.get('etag')?.trim()
    if (validator.startsWith('"') || validator.startsWith('W/') || validator.startsWith('w/')) {
      if (etag === undefined) return false
      return !etag.startsWith('W/') && !etag.startsWith('w/') && etag === validator
    }
    const lastModified = cached.headers.get('last-modified')?.trim()
    return lastModified !== undefined && lastModified === validator
  }

  async function matchCached(path: string): Promise<Response | undefined> {
    try {
      const cache = await scope.caches.open(CACHE_NAME)
      return await cache.match(path)
    } catch {
      return undefined
    }
  }

  async function serveAsset(request: Request, path: string): Promise<Response> {
    const cached = await matchCached(path)
    if (!cached) return fetch(request)
    if (!AUDIO_ASSETS.has(path)) return cached
    const rangeHeader = request.headers.get('range')
    if (!rangeHeader) return cached
    if (!ifRangeMatches(cached, request.headers.get('if-range'))) return cached
    return serveRange(cached, rangeHeader)
  }

  async function serveDocument(request: Request, path: string): Promise<Response> {
    const cached = await matchCached(path)
    if (!cached) return fetch(request)
    // A cached document carries its canonical URL; a fresh Response keeps the requested alias URL.
    return new Response(cached.body, {
      status: cached.status,
      statusText: cached.statusText,
      headers: cached.headers
    })
  }

  function handleFetch(event: PwaFetchEvent): void {
    const request = event.request
    if (request.method !== 'GET') return

    const url = new URL(request.url)
    if (url.origin !== self.location.origin) return

    const canonicalDocument = NAVIGATION_ALIASES[url.pathname]
    if (canonicalDocument) {
      event.respondWith(serveDocument(request, canonicalDocument))
      return
    }

    if (!KNOWN_ASSETS.has(url.pathname)) return
    event.respondWith(serveAsset(request, url.pathname))
  }

  function handleMessage(event: PwaMessageEvent): void {
    const data = event.data
    if (typeof data !== 'object' || data === null || !('type' in data)) return
    if (data.type === 'SKIP_WAITING') void scope.skipWaiting()
  }

  scope.addEventListener('install', (event) => {
    event.waitUntil(installRelease())
  })
  scope.addEventListener('activate', (event) => {
    event.waitUntil(cleanUp())
  })
  scope.addEventListener('fetch', handleFetch)
  scope.addEventListener('message', handleMessage)
})()
