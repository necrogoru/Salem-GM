import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KOFI_OVERLAY_SCRIPT_URL, KOFI_PAGE_ID } from '@/constants/support'

const KOFI_WIDGET_STYLE_ID = 'kofi-overlay-widget-style'

function setupWidgetDraw() {
  const clicked = { desktop: 0, mobile: 0 }
  let desktopButton: HTMLElement | null = null
  let mobileButton: HTMLElement | null = null

  const createFrameButton = (kind: 'desktop' | 'mobile'): HTMLElement => {
    const wrapper = document.createElement('div')
    wrapper.className =
      kind === 'mobile' ? 'floatingchat-container-wrap-mobi' : 'floatingchat-container-wrap'
    const frame = document.createElement('iframe')
    frame.className = kind === 'mobile' ? 'floatingchat-container-mobi' : 'floatingchat-container'
    wrapper.append(frame)
    document.body.append(wrapper)
    const doc = frame.contentDocument
    if (!doc) throw new Error('Missing iframe document')
    const button = doc.createElement('div')
    button.className = 'floatingchat-donate-button closed'
    button.addEventListener('click', () => {
      clicked[kind] += 1
      button.classList.remove('closed')
      button.classList.add('open')
    })
    doc.body.append(button)
    return button
  }

  const draw = vi.fn<() => void>(() => {
    desktopButton = createFrameButton('desktop')
    mobileButton = createFrameButton('mobile')
  })

  return {
    draw,
    clicked,
    getButton: (kind: 'desktop' | 'mobile') => (kind === 'desktop' ? desktopButton : mobileButton)
  }
}

async function loadService() {
  return import('@/services/kofiWidgetService')
}

describe('kofiWidgetService', () => {
  let appendedScripts: HTMLScriptElement[]
  let addedNodes: Node[]

  beforeEach(() => {
    vi.resetModules()
    appendedScripts = []
    addedNodes = []
    const originalAppend = document.head.append.bind(document.head)
    vi.spyOn(document.head, 'append').mockImplementation((...nodes: (Node | string)[]) => {
      for (const node of nodes) {
        if (node instanceof HTMLScriptElement) {
          appendedScripts.push(node)
          continue
        }
        if (!(node instanceof Node)) continue
        addedNodes.push(node)
        originalAppend(node)
      }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete window.kofiWidgetOverlay
    for (const node of addedNodes) node.parentNode?.removeChild(node)
    document.body.innerHTML = ''
  })

  it('loads the overlay script, draws once and toggles the hidden donate button', async () => {
    const widget = setupWidgetDraw()
    const { openKofiTipWidget } = await loadService()

    const opening = openKofiTipWidget()
    expect(appendedScripts).toHaveLength(1)
    expect(appendedScripts[0]?.getAttribute('src')).toBe(KOFI_OVERLAY_SCRIPT_URL)

    window.kofiWidgetOverlay = { draw: widget.draw }
    appendedScripts[0]?.dispatchEvent(new Event('load'))
    await opening

    expect(widget.draw).toHaveBeenCalledTimes(1)
    expect(widget.draw).toHaveBeenCalledWith(KOFI_PAGE_ID, { type: 'floating-chat' })
    expect(widget.clicked).toEqual({ desktop: 1, mobile: 0 })
    const style = document.getElementById(KOFI_WIDGET_STYLE_ID)
    expect(style?.textContent).toContain('visibility: hidden !important')
    expect(style?.textContent).toContain('pointer-events: none !important')
    expect(style?.textContent).toContain('max-width: calc(100vw - 32px)')

    await openKofiTipWidget()
    expect(appendedScripts).toHaveLength(1)
    expect(widget.draw).toHaveBeenCalledTimes(1)
    expect(widget.clicked).toEqual({ desktop: 1, mobile: 0 })

    const desktopButton = widget.getButton('desktop')
    if (!desktopButton) throw new Error('Missing desktop button')
    desktopButton.classList.remove('open')
    desktopButton.classList.add('closed')
    await openKofiTipWidget()
    expect(widget.clicked).toEqual({ desktop: 2, mobile: 0 })
  })

  it('triggers the mobile donate button on small devices', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn<() => { matches: boolean }>().mockReturnValue({ matches: true })
    )
    const widget = setupWidgetDraw()
    const { openKofiTipWidget } = await loadService()

    const opening = openKofiTipWidget()
    window.kofiWidgetOverlay = { draw: widget.draw }
    appendedScripts[0]?.dispatchEvent(new Event('load'))
    await opening

    expect(widget.clicked).toEqual({ desktop: 0, mobile: 1 })
  })

  it('rejects when the script fails and allows a retry', async () => {
    const widget = setupWidgetDraw()
    const { openKofiTipWidget } = await loadService()

    const failing = openKofiTipWidget()
    appendedScripts[0]?.dispatchEvent(new Event('error'))
    await expect(failing).rejects.toThrow('Ko-fi widget script failed to load')
    expect(widget.draw).not.toHaveBeenCalled()

    const retrying = openKofiTipWidget()
    expect(appendedScripts).toHaveLength(2)
    window.kofiWidgetOverlay = { draw: widget.draw }
    appendedScripts[1]?.dispatchEvent(new Event('load'))
    await retrying
    expect(widget.draw).toHaveBeenCalledTimes(1)
    expect(widget.clicked).toEqual({ desktop: 1, mobile: 0 })
    expect(document.querySelectorAll(`#${KOFI_WIDGET_STYLE_ID}`)).toHaveLength(1)
  })
})
