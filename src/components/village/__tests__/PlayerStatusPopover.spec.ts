import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import PlayerStatusPopover from '@/components/village/PlayerStatusPopover.vue'
import type { Player } from '@/types/game'

function createPlayer(alive = true, name = 'Ana'): Player {
  return {
    id: 'player-1',
    name,
    characterId: 'abigail-williams',
    alive
  }
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({})
  }
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
}

let wrapper: VueWrapper | null = null
let anchor: HTMLButtonElement | null = null

function createAnchor(): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.innerHTML = '<span>trigger</span>'
  document.body.appendChild(button)
  anchor = button
  return button
}

function mountPopover(
  player: Player,
  anchorEl: HTMLElement,
  popoverId = 'status-popover-1'
): VueWrapper {
  wrapper = mount(PlayerStatusPopover, {
    attachTo: document.body,
    props: { player, anchor: anchorEl, popoverId }
  })
  return wrapper
}

function queryPopover(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-testid="player-status-popover"]')
  if (!element) throw new Error('Popover not rendered')
  return element
}

function action(status: 'alive' | 'eliminated'): HTMLButtonElement {
  const element = queryPopover().querySelector<HTMLButtonElement>(
    `[data-testid="player-status-${status}"]`
  )
  if (!element) throw new Error(`Missing ${status} action`)
  return element
}

describe('PlayerStatusPopover', () => {
  beforeEach(() => {
    setLocale('es')
    setViewport(1024, 768)
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    anchor?.remove()
    anchor = null
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('renders the teleported dialog with Spanish copy, badge and actions', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(), anchorEl, 'popover-fixed')

    const popover = queryPopover()
    expect(popover.parentElement).toBe(document.body)
    expect(popover.id).toBe('popover-fixed')
    expect(popover.getAttribute('role')).toBe('dialog')

    const title = popover.querySelector<HTMLElement>('[data-testid="player-status-title"]')
    expect(title?.textContent.trim()).toBe('Estado de Ana')
    expect(title?.id).toBeTruthy()
    expect(popover.getAttribute('aria-labelledby')).toBe(title?.id)

    const badge = popover.querySelector<HTMLElement>('[data-testid="player-status-badge"]')
    expect(badge?.textContent.trim()).toBe('Viva')
    expect(badge?.classList.contains('sal-badge--success')).toBe(true)

    expect(action('alive').textContent.trim()).toBe('Viva')
    expect(action('alive').classList.contains('sal-button--secondary')).toBe(true)
    expect(action('eliminated').textContent.trim()).toBe('Eliminada')
    expect(action('eliminated').classList.contains('sal-button--danger')).toBe(true)
    expect(document.activeElement).toBe(action('alive'))
  })

  it('shows the eliminated badge with danger tone for a dead player', () => {
    mountPopover(createPlayer(false, 'Beto'), createAnchor())

    const badge = queryPopover().querySelector<HTMLElement>('[data-testid="player-status-badge"]')
    expect(badge?.textContent.trim()).toBe('Eliminada')
    expect(badge?.classList.contains('sal-badge--danger')).toBe(true)
    expect(badge?.classList.contains('sal-badge--success')).toBe(false)
    expect(queryPopover().textContent).toContain('Estado de Beto')
  })

  it('selecting the other status emits select, closes and returns focus', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(), anchorEl)

    action('eliminated').click()

    expect(wrapper?.emitted('select')).toEqual([[false]])
    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(document.activeElement).toBe(anchorEl)
  })

  it('reviving a dead player emits select true', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(false), anchorEl)

    action('alive').click()

    expect(wrapper?.emitted('select')).toEqual([[true]])
    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(document.activeElement).toBe(anchorEl)
  })

  it('selecting the current status closes and focuses without emitting select', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(), anchorEl)

    action('alive').click()

    expect(wrapper?.emitted('select')).toBeUndefined()
    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(document.activeElement).toBe(anchorEl)
  })

  it('closes on Escape and restores focus to the trigger', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(), anchorEl)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(wrapper?.emitted('select')).toBeUndefined()
    expect(document.activeElement).toBe(anchorEl)
  })

  it('closes on outside pointerdown without stealing focus', () => {
    const anchorEl = createAnchor()
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    mountPopover(createPlayer(), anchorEl)
    const focusedAction = action('alive')
    expect(document.activeElement).toBe(focusedAction)

    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))

    expect(wrapper?.emitted('close')).toHaveLength(1)
    expect(document.activeElement).not.toBe(anchorEl)
    expect(document.activeElement).toBe(focusedAction)
  })

  it('ignores pointerdown on the trigger and inside the window', () => {
    const anchorEl = createAnchor()
    mountPopover(createPlayer(), anchorEl)

    anchorEl.querySelector('span')?.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    anchorEl.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    action('alive').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    queryPopover().dispatchEvent(new Event('pointerdown', { bubbles: true }))

    expect(wrapper?.emitted('close')).toBeUndefined()
  })

  it('cycles focus between both actions with Tab and Shift+Tab', () => {
    mountPopover(createPlayer(), createAnchor())
    const alive = action('alive')
    const eliminated = action('eliminated')

    expect(document.activeElement).toBe(alive)

    alive.focus()
    alive.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(eliminated)

    eliminated.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    )
    expect(document.activeElement).toBe(alive)

    alive.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true
      })
    )
    expect(document.activeElement).toBe(eliminated)

    eliminated.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true
      })
    )
    expect(document.activeElement).toBe(alive)
  })

  it('removes document and window listeners on unmount', () => {
    const documentAdd = vi.spyOn(document, 'addEventListener')
    const documentRemove = vi.spyOn(document, 'removeEventListener')
    const windowAdd = vi.spyOn(window, 'addEventListener')
    const windowRemove = vi.spyOn(window, 'removeEventListener')
    const current = mountPopover(createPlayer(), createAnchor())

    const keydownListener = documentAdd.mock.calls.find(([type]) => type === 'keydown')?.[1]
    const pointerdownListener = documentAdd.mock.calls.find(([type]) => type === 'pointerdown')?.[1]
    const resizeListener = windowAdd.mock.calls.find(([type]) => type === 'resize')?.[1]
    const scrollListener = windowAdd.mock.calls.find(([type]) => type === 'scroll')?.[1]
    expect(keydownListener).toBeTypeOf('function')
    expect(pointerdownListener).toBeTypeOf('function')
    expect(resizeListener).toBeTypeOf('function')
    expect(scrollListener).toBeTypeOf('function')

    current.unmount()
    wrapper = null

    expect(documentRemove).toHaveBeenCalledWith('keydown', keydownListener)
    expect(documentRemove).toHaveBeenCalledWith('pointerdown', pointerdownListener)
    expect(windowRemove).toHaveBeenCalledWith('resize', resizeListener)
    expect(windowRemove).toHaveBeenCalledWith('scroll', scrollListener, true)

    const emittedBefore = current.emitted()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    window.dispatchEvent(new Event('resize'))
    expect(current.emitted()).toEqual(emittedBefore)
  })

  it('anchors above centred on the trigger with the arrow on its centre', async () => {
    const anchorEl = createAnchor()
    vi.spyOn(anchorEl, 'getBoundingClientRect').mockReturnValue(rect(400, 300, 40, 40))
    mountPopover(createPlayer(), anchorEl)
    await nextTick()

    const popover = queryPopover()
    expect(popover.classList.contains('is-below')).toBe(false)
    expect(popover.style.left).toBe('292px')
    expect(popover.style.top).toBe('184px')
    expect(popover.style.getPropertyValue('--arrow-left')).toBe('128px')
  })

  it('clamps the window and arrow near both viewport sides', async () => {
    const leftAnchor = createAnchor()
    vi.spyOn(leftAnchor, 'getBoundingClientRect').mockReturnValue(rect(20, 300, 40, 40))
    mountPopover(createPlayer(), leftAnchor)
    await nextTick()

    let popover = queryPopover()
    expect(popover.style.left).toBe('8px')
    expect(popover.style.getPropertyValue('--arrow-left')).toBe('32px')

    wrapper?.unmount()
    wrapper = null
    leftAnchor.remove()
    anchor = null

    const rightAnchor = createAnchor()
    vi.spyOn(rightAnchor, 'getBoundingClientRect').mockReturnValue(rect(1000, 300, 40, 40))
    mountPopover(createPlayer(), rightAnchor)
    await nextTick()

    popover = queryPopover()
    expect(popover.style.left).toBe('760px')
    expect(popover.style.getPropertyValue('--arrow-left')).toBe('240px')
  })

  it('flips below when there is not enough room above', async () => {
    const anchorEl = createAnchor()
    vi.spyOn(anchorEl, 'getBoundingClientRect').mockReturnValue(rect(400, 60, 40, 40))
    mountPopover(createPlayer(), anchorEl)
    await nextTick()

    const popover = queryPopover()
    expect(popover.classList.contains('is-below')).toBe(true)
    expect(popover.style.top).toBe('112px')
    expect(popover.style.left).toBe('292px')
    expect(popover.style.getPropertyValue('--arrow-left')).toBe('128px')
  })

  it('repositions on resize and scroll', async () => {
    const anchorEl = createAnchor()
    const anchorRect = vi
      .spyOn(anchorEl, 'getBoundingClientRect')
      .mockReturnValue(rect(400, 300, 40, 40))
    mountPopover(createPlayer(), anchorEl)
    await nextTick()

    anchorRect.mockReturnValue(rect(500, 400, 40, 40))
    window.dispatchEvent(new Event('resize'))
    await nextTick()

    let popover = queryPopover()
    expect(popover.style.left).toBe('392px')
    expect(popover.style.top).toBe('284px')

    anchorRect.mockReturnValue(rect(300, 400, 40, 40))
    document.dispatchEvent(new Event('scroll'))
    await nextTick()

    popover = queryPopover()
    expect(popover.style.left).toBe('192px')
    expect(popover.style.top).toBe('284px')
  })
})
