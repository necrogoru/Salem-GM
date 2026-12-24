import { KOFI_OVERLAY_SCRIPT_URL, KOFI_PAGE_ID } from '@/constants/support'

interface KofiOverlayWidget {
  draw: (pageId: string, config: Record<string, string>) => void
}

declare global {
  interface Window {
    kofiWidgetOverlay?: KofiOverlayWidget
  }
}

const KOFI_WIDGET_STYLE_ID = 'kofi-overlay-widget-style'
const KOFI_WIDGET_STYLE_WAIT_MS = 1500
let scriptPromise: Promise<KofiOverlayWidget> | null = null
let widgetDrawn = false

function injectWidgetStyles(): void {
  if (document.getElementById(KOFI_WIDGET_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = KOFI_WIDGET_STYLE_ID
  style.textContent = `
.floatingchat-container-wrap,
.floatingchat-container-wrap-mobi {
  visibility: hidden !important;
  pointer-events: none !important;
}
.floating-chat-kofi-popup-iframe,
.floating-chat-kofi-popup-iframe-mobi {
  max-width: calc(100vw - 32px);
}`
  document.head.append(style)
}

function loadWidgetScript(): Promise<KofiOverlayWidget> {
  if (window.kofiWidgetOverlay) return Promise.resolve(window.kofiWidgetOverlay)
  if (scriptPromise) return scriptPromise
  const promise = new Promise<KofiOverlayWidget>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = KOFI_OVERLAY_SCRIPT_URL
    script.async = true
    script.addEventListener('load', () => {
      if (window.kofiWidgetOverlay) resolve(window.kofiWidgetOverlay)
      else reject(new Error('Ko-fi widget script did not initialize'))
    })
    script.addEventListener('error', () => {
      reject(new Error('Ko-fi widget script failed to load'))
    })
    document.head.append(script)
  }).catch((error: unknown) => {
    scriptPromise = null
    throw error
  })
  scriptPromise = promise
  return promise
}

function waitForWidgetStyles(): Promise<void> {
  const pending = Array.from(
    document.querySelectorAll<HTMLLinkElement>(
      'link[href*="storage.ko-fi.com/cdn/scripts/"]'
    )
  ).filter((link) => !link.sheet)
  if (pending.length === 0) return Promise.resolve()
  return new Promise((resolve) => {
    let remaining = pending.length
    const finish = (): void => {
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(finish, KOFI_WIDGET_STYLE_WAIT_MS)
    const handleDone = (): void => {
      remaining -= 1
      if (remaining <= 0) finish()
    }
    for (const link of pending) {
      link.addEventListener('load', handleDone, { once: true })
      link.addEventListener('error', handleDone, { once: true })
    }
  })
}

function isSmallDevice(): boolean {
  if (typeof window.matchMedia !== 'function') return false
  return window.matchMedia('only screen and (max-device-width: 1000px)').matches
}

function getDonateButton(): HTMLElement | null {
  const selector = isSmallDevice()
    ? 'iframe.floatingchat-container-mobi'
    : 'iframe.floatingchat-container'
  const frame = document.querySelector<HTMLIFrameElement>(selector)
  return frame?.contentDocument?.querySelector<HTMLElement>('.floatingchat-donate-button') ?? null
}

export async function openKofiTipWidget(): Promise<void> {
  injectWidgetStyles()
  const widget = await loadWidgetScript()
  if (!widgetDrawn) {
    widget.draw(KOFI_PAGE_ID, { type: 'floating-chat' })
    widgetDrawn = true
  }
  await waitForWidgetStyles()
  const button = getDonateButton()
  if (!button) throw new Error('Ko-fi widget button not found')
  if (button.classList.contains('closed')) button.click()
}
