import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { createGameApp } from '@/composables/game/createGameApp'
import { startLobby } from '@/composables/game/startup'
import { LOCALE_STORAGE_KEY, MESSAGES } from '@/locales'
import type { SupportedLocale } from '@/locales/types'

const audioMocks = vi.hoisted(() => ({
  playCue: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  stopNarration: vi.fn<() => void>(),
  playAmbient: vi.fn<() => void>(),
  stopAmbient: vi.fn<() => void>(),
  playSfx: vi.fn<() => (() => void) | undefined>(),
  isMuted: vi.fn<() => boolean>(() => false),
  toggleMute: vi.fn<() => boolean>(() => true)
}))

vi.mock('@/services/audioService', () => ({
  playCue: audioMocks.playCue,
  stopNarration: audioMocks.stopNarration,
  playAmbient: audioMocks.playAmbient,
  stopAmbient: audioMocks.stopAmbient,
  playSfx: audioMocks.playSfx,
  isMuted: audioMocks.isMuted,
  toggleMute: audioMocks.toggleMute
}))

async function renderLobby(locale: SupportedLocale): Promise<string> {
  const { app } = createGameApp({ mode: 'server', locale })
  return renderToString(app)
}

describe('pre-paint boot failure handling', () => {
  const entryFiles = [
    ['en', 'index.html'],
    ['es', 'es/index.html'],
    ['de', 'de/index.html']
  ] as const

  it.each(entryFiles)(
    'keeps loading during a blocked font stylesheet and releases on entry module failure in %s',
    (_locale, file) => {
      const dom = new JSDOM(readFileSync(file, 'utf8'), { runScripts: 'dangerously' })
      const { document } = dom.window
      const booting = () => document.documentElement.classList.contains('sal-booting')

      try {
        expect(booting()).toBe(true)

        const fontLink = document.createElement('link')
        fontLink.rel = 'stylesheet'
        fontLink.href = 'https://fonts.googleapis.com/css2?family=Silkscreen'
        document.head.append(fontLink)
        fontLink.dispatchEvent(new dom.window.Event('error'))
        expect(booting()).toBe(true)

        const entry = document.createElement('script')
        entry.type = 'module'
        entry.src = '/assets/main.js'
        document.head.append(entry)
        entry.dispatchEvent(new dom.window.Event('error'))
        expect(booting()).toBe(false)
      } finally {
        dom.window.close()
      }
    }
  )

  it.each(entryFiles)('ignores unhandled rejections in %s', (_locale, file) => {
    const dom = new JSDOM(readFileSync(file, 'utf8'), { runScripts: 'dangerously' })
    const { document } = dom.window

    try {
      expect(document.documentElement.classList.contains('sal-booting')).toBe(true)
      dom.window.dispatchEvent(new dom.window.Event('unhandledrejection'))
      expect(document.documentElement.classList.contains('sal-booting')).toBe(true)
    } finally {
      dom.window.close()
    }
  })
})

describe('browser lobby startup', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    document.documentElement.className = ''
    document.documentElement.lang = ''
    document.title = ''
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    document.body.innerHTML = ''
    document.head.innerHTML = ''
    document.documentElement.className = ''
    vi.restoreAllMocks()
  })

  it('hydrates the generated lobby, applies the saved locale and then releases loading', async () => {
    document.body.innerHTML = `<div id="app">${await renderLobby('en')}</div>`
    document.documentElement.classList.add('sal-booting')
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es')
    window.history.replaceState(null, '', '/?utm=1#rules')
    const input = document.querySelector('form input')
    const heading = document.querySelector('h1')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    await startLobby()

    expect(document.documentElement.classList.contains('sal-booting')).toBe(false)
    expect(document.documentElement.lang).toBe('es')
    expect(document.title).toBe(MESSAGES.es.app.documentTitle)
    expect(window.location.pathname).toBe('/es/')
    expect(window.location.search).toBe('?utm=1')
    expect(window.location.hash).toBe('#rules')
    expect(document.querySelector('form input')).toBe(input)
    expect(document.querySelector('h1')).toBe(heading)
    expect(document.body.textContent).toContain(MESSAGES.es.lobby.registrationTitle)
    expect(warn.mock.calls.flat().join(' ')).not.toMatch(/hydration/i)
  })

  it('keeps the explicit locale path when it conflicts with stored language', async () => {
    document.body.innerHTML = `<div id="app">${await renderLobby('de')}</div>`
    document.documentElement.classList.add('sal-booting')
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es')
    window.history.replaceState(null, '', '/de/')

    await startLobby()

    expect(document.documentElement.classList.contains('sal-booting')).toBe(false)
    expect(document.documentElement.lang).toBe('de')
    expect(window.location.pathname).toBe('/de/')
    expect(document.body.textContent).toContain(MESSAGES.de.lobby.registrationTitle)
  })

  it('mounts the client app for an empty development template and releases loading', async () => {
    document.body.innerHTML = '<div id="app"><!--app-html--></div>'
    document.documentElement.classList.add('sal-booting')
    window.history.replaceState(null, '', '/de/')

    await startLobby()

    expect(document.documentElement.classList.contains('sal-booting')).toBe(false)
    expect(document.querySelector('#app input')).not.toBeNull()
    expect(document.body.textContent).toContain(MESSAGES.de.lobby.registrationTitle)
  })

  it('releases loading when startup fails', async () => {
    document.documentElement.classList.add('sal-booting')

    await expect(startLobby()).rejects.toThrow('Missing #app container')

    expect(document.documentElement.classList.contains('sal-booting')).toBe(false)
  })
})
