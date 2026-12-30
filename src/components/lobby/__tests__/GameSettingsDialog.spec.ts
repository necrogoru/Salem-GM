import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import GameSettingsDialog from '@/components/lobby/GameSettingsDialog.vue'
import { MESSAGES } from '@/locales'
import type { WitchVoiceError, WitchVoiceStatus } from '@/types/witchVoice'

const kofiWidgetMocks = vi.hoisted(() => ({
  openKofiTipWidget: vi.fn<() => Promise<void>>()
}))

vi.mock('@/services/kofiWidgetService', () => ({
  openKofiTipWidget: kofiWidgetMocks.openKofiTipWidget
}))

interface SettingsProps {
  witchVoiceEnabled?: boolean
  witchVoiceStatus?: WitchVoiceStatus
  witchVoiceProgress?: number | null
  witchVoiceError?: WitchVoiceError | null
}

function mountSettings(props: SettingsProps = {}) {
  return mount(GameSettingsDialog, {
    props: {
      open: true,
      audioEnabled: true,
      ...props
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

describe('GameSettingsDialog witch voice experiment', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
    kofiWidgetMocks.openKofiTipWidget.mockReset()
  })

  it('renders the opt-in block off by default and emits the model update', async () => {
    const wrapper = mountSettings()
    const toggle = wrapper.get('[data-testid="witch-voice-toggle"]')

    expect(wrapper.text()).toContain(MESSAGES.en.settings.witchVoiceLabel)
    expect(wrapper.text()).toContain(MESSAGES.en.settings.witchVoiceHint)
    expect(toggle.attributes('aria-label')).toBe(MESSAGES.en.settings.witchVoiceToggleLabel)
    expect(toggle.attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('[data-testid="witch-voice-settings-status"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="witch-voice-settings-error"]').exists()).toBe(false)

    await toggle.trigger('click')
    expect(wrapper.emitted('update:witchVoiceEnabled')).toEqual([[true]])
    wrapper.unmount()
  })

  it('renders no status or error lines while disabled', () => {
    const wrapper = mountSettings({
      witchVoiceEnabled: false,
      witchVoiceStatus: 'loading',
      witchVoiceProgress: 0.42,
      witchVoiceError: 'microphone'
    })

    expect(wrapper.find('[data-testid="witch-voice-settings-status"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="witch-voice-settings-error"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows loading progress and ready copy while enabled', async () => {
    const wrapper = mountSettings({
      witchVoiceEnabled: true,
      witchVoiceStatus: 'loading',
      witchVoiceProgress: 0.42
    })

    expect(wrapper.get('[data-testid="witch-voice-toggle"]').attributes('aria-pressed')).toBe('true')
    const status = wrapper.get('[data-testid="witch-voice-settings-status"]')
    expect(status.attributes('role')).toBe('status')
    expect(status.text()).toBe('Downloading speech model… 42%')
    expect(wrapper.find('[data-testid="witch-voice-settings-error"]').exists()).toBe(false)

    await wrapper.setProps({ witchVoiceProgress: null })
    expect(wrapper.get('[data-testid="witch-voice-settings-status"]').text()).toBe(
      'Downloading speech model…'
    )

    await wrapper.setProps({ witchVoiceStatus: 'ready' })
    expect(wrapper.get('[data-testid="witch-voice-settings-status"]').text()).toBe(
      MESSAGES.en.settings.witchVoiceReady
    )
    wrapper.unmount()
  })

  it.each([
    [
      'unsupported',
      'Voice trigger is not supported by this browser. The random laugh timer stays active.'
    ],
    ['microphone', 'Microphone access failed. The random laugh timer stays active.'],
    ['model', 'Could not load the speech model. The random laugh timer stays active.']
  ] as const)('shows the localized %s error as an alert', (error, copy) => {
    const wrapper = mountSettings({
      witchVoiceEnabled: true,
      witchVoiceStatus: 'fallback',
      witchVoiceError: error
    })

    const alert = wrapper.get('[data-testid="witch-voice-settings-error"]')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toBe(copy)
    expect(wrapper.find('[data-testid="witch-voice-settings-status"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
