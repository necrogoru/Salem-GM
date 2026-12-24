import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import GameSettingsDialog from '@/components/lobby/GameSettingsDialog.vue'

const kofiWidgetMocks = vi.hoisted(() => ({
  openKofiTipWidget: vi.fn<() => Promise<void>>()
}))

vi.mock('@/services/kofiWidgetService', () => ({
  openKofiTipWidget: kofiWidgetMocks.openKofiTipWidget
}))

function mountSettings() {
  return mount(GameSettingsDialog, {
    props: {
      open: true,
      audioEnabled: true
    }
  })
}

describe('GameSettingsDialog Ko-fi support', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
    kofiWidgetMocks.openKofiTipWidget.mockReset()
  })

  it('opens the Ko-fi widget and closes the dialog on success', async () => {
    let resolveOpen: (() => void) | undefined
    kofiWidgetMocks.openKofiTipWidget.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveOpen = resolve
      })
    )
    const wrapper = mountSettings()
    const button = wrapper.get('[data-testid="kofi-support-button"]')

    await button.trigger('click')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.attributes('aria-busy')).toBe('true')

    resolveOpen?.()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the dialog open, shows an error and retries', async () => {
    kofiWidgetMocks.openKofiTipWidget.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mountSettings()
    const button = wrapper.get('[data-testid="kofi-support-button"]')

    await button.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Could not open the Ko-fi widget. Check your connection and try again.'
    )
    expect(button.attributes('disabled')).toBeUndefined()

    kofiWidgetMocks.openKofiTipWidget.mockResolvedValueOnce(undefined)
    await button.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
