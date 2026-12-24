import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import GameSupportDialog from '@/components/lobby/GameSupportDialog.vue'

const WIDGET_URL = 'https://ko-fi.com/necrogoru/?hidefeed=true&widget=true&embed=true'

describe('GameSupportDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
  })

  it('shows loading, reveals the embedded Ko-fi widget on load, and resets on reopen', async () => {
    const wrapper = mount(GameSupportDialog, { props: { open: true } })
    expect(wrapper.get('[role="dialog"]').text()).toContain('Support this app')

    const frame = wrapper.get('[data-testid="kofi-widget"]')
    expect(frame.element.tagName).toBe('IFRAME')
    expect(frame.attributes('src')).toBe(WIDGET_URL)
    expect(frame.attributes('title')).toBe('Ko-fi tip widget')
    expect(wrapper.get('[role="status"]').text()).toBe('Loading Ko-fi…')

    await frame.trigger('load')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="kofi-widget"]').exists()).toBe(true)

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    expect(wrapper.get('[role="status"]').text()).toBe('Loading Ko-fi…')
    wrapper.unmount()
  })

  it('shows an error with retry that reloads the iframe', async () => {
    const wrapper = mount(GameSupportDialog, { props: { open: true } })
    const firstFrame = wrapper.get('[data-testid="kofi-widget"]')

    await firstFrame.trigger('error')
    expect(wrapper.find('[data-testid="kofi-widget"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toBe('Could not load the Ko-fi widget.')

    await wrapper.get('[data-testid="kofi-retry-button"]').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toBe('Loading Ko-fi…')
    const retryFrame = wrapper.get('[data-testid="kofi-widget"]')
    expect(retryFrame.element).not.toBe(firstFrame.element)

    await retryFrame.trigger('load')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each([
    [
      'de',
      {
        title: 'Diese App unterstützen',
        widgetTitle: 'Ko-fi-Trinkgeld-Widget',
        loading: 'Ko-fi wird geladen…',
        loadError: 'Das Ko-fi-Widget konnte nicht geladen werden.',
        retry: 'Erneut versuchen'
      }
    ],
    [
      'es',
      {
        title: 'Apoyar esta aplicación',
        widgetTitle: 'Widget de propinas de Ko-fi',
        loading: 'Cargando Ko-fi…',
        loadError: 'No se pudo cargar el widget de Ko-fi.',
        retry: 'Reintentar'
      }
    ]
  ] as const)('renders %s copy and error retry', async (locale, copy) => {
    setLocale(locale)
    const wrapper = mount(GameSupportDialog, { props: { open: true } })
    expect(wrapper.get('[role="dialog"]').text()).toContain(copy.title)
    expect(wrapper.get('[data-testid="kofi-widget"]').attributes('title')).toBe(copy.widgetTitle)
    expect(wrapper.get('[role="status"]').text()).toBe(copy.loading)

    await wrapper.get('[data-testid="kofi-widget"]').trigger('error')
    expect(wrapper.get('[role="alert"]').text()).toBe(copy.loadError)
    expect(wrapper.get('[data-testid="kofi-retry-button"]').text()).toBe(copy.retry)
    wrapper.unmount()
  })
})
