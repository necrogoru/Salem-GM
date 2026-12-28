import { beforeEach, describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { setLocale } from '@/composables/game/useLocale'
import SalButton from '@/components/sal-ui/SalButton.vue'
import SalCard from '@/components/sal-ui/SalCard.vue'
import SalModal from '@/components/sal-ui/SalModal.vue'
import SalBadge from '@/components/sal-ui/SalBadge.vue'
import SalInput from '@/components/sal-ui/SalInput.vue'
import SalToggleButton from '@/components/sal-ui/SalToggleButton.vue'

describe('SalToggleButton', () => {
  it('exposes its label and pressed state and updates its model', async () => {
    const wrapper = mount(SalToggleButton, {
      props: { modelValue: false, label: 'Mensaje de bienvenida' }
    })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Mensaje de bienvenida')
    expect(button.attributes('aria-pressed')).toBe('false')
    await button.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([true])
    await wrapper.setProps({ modelValue: true })
    expect(button.attributes('aria-pressed')).toBe('true')
  })
})

describe('SalButton', () => {
  it('renders slot content and applies variant and size classes', () => {
    const wrapper = mount(SalButton, {
      props: {
        variant: 'danger',
        size: 'lg'
      },
      slots: {
        default: 'Eliminar'
      }
    })

    const button = wrapper.get('button')
    expect(button.text()).toBe('Eliminar')
    expect(button.classes()).toContain('sal-button--danger')
    expect(button.classes()).toContain('sal-button--lg')
    expect(button.attributes('type')).toBe('button')
  })

  it('keeps icon-only styling opt-in', () => {
    const wrapper = mount(SalButton, {
      slots: {
        default: 'Aceptar'
      }
    })

    expect(wrapper.get('button').classes()).not.toContain('sal-button--icon-only')
  })

  it('applies icon-only class for each size', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      const wrapper = mount(SalButton, {
        props: {
          iconOnly: true,
          size
        },
        slots: {
          default: '!'
        }
      })

      const button = wrapper.get('button')
      expect(button.classes()).toContain('sal-button--icon-only')
      expect(button.classes()).toContain(`sal-button--${size}`)
    }
  })

  it('respects disabled prop', () => {
    const wrapper = mount(SalButton, {
      props: {
        disabled: true
      },
      slots: {
        default: 'Aceptar'
      }
    })

    const button = wrapper.get('button')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.classes()).toContain('is-disabled')
  })
})

describe('SalCard', () => {
  it('renders default, header, and footer slots', () => {
    const wrapper = mount(SalCard, {
      props: {
        variant: 'parchment',
        selected: true
      },
      slots: {
        header: 'Título',
        default: 'Contenido',
        footer: 'Pie'
      }
    })

    expect(wrapper.text()).toContain('Título')
    expect(wrapper.text()).toContain('Contenido')
    expect(wrapper.text()).toContain('Pie')
    expect(wrapper.classes()).toContain('sal-card--parchment')
    expect(wrapper.classes()).toContain('is-selected')
  })
})

describe('SalBadge', () => {
  it('renders badge text with tone and size', () => {
    const wrapper = mount(SalBadge, {
      props: {
        tone: 'danger',
        size: 'sm'
      },
      slots: {
        default: 'Gato Negro'
      }
    })

    expect(wrapper.text()).toBe('Gato Negro')
    expect(wrapper.classes()).toContain('sal-badge--danger')
    expect(wrapper.classes()).toContain('sal-badge--sm')
  })
})

describe('SalInput', () => {
  it('supports v-model via defineModel and renders label and error', async () => {
    const wrapper = mount(SalInput, {
      props: {
        modelValue: 'Tituba',
        label: 'Nombre',
        placeholder: 'Jugador',
        error: 'Requerido'
      }
    })

    const input = wrapper.get('input')
    const label = wrapper.get('label')
    const error = wrapper.get('[role="alert"]')

    expect(label.text()).toBe('Nombre')
    expect(label.attributes('for')).toBe(input.attributes('id'))
    expect(error.text()).toBe('Requerido')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect((input.element as HTMLInputElement).value).toBe('Tituba')

    await input.setValue('Sarah Good')
    expect(wrapper.emitted('update:modelValue')).toEqual([['Sarah Good']])
  })
})

describe('SalModal', () => {
  beforeEach(() => {
    setLocale('es')
  })
  it('traps focus when enabled and restores it on close', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const wrapper = mount(SalModal, {
      attachTo: document.body,
      props: { open: true, title: 'Restart', manageFocus: true, size: 'lg' },
      slots: { footer: '<button>First</button><button>Last</button>' }
    })
    await wrapper.vm.$nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.classes()).toContain('sal-modal__dialog--lg')
    expect(dialog.element.contains(document.activeElement)).toBe(true)
    const buttons = dialog.findAll('button')
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    if (!first || !last) throw new Error('Expected dialog buttons')
    last.element.focus()
    await last.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(first.element)
    await wrapper.setProps({ open: false })
    expect(document.activeElement).toBe(opener)
    wrapper.unmount()
    opener.remove()
  })

  it('supports v-model:open via defineModel and closes on close button', async () => {
    const wrapper = mount(SalModal, {
      props: {
        open: true,
        title: 'El Alba',
        'onUpdate:open': (value: boolean) => {
          void wrapper.setProps({ open: value })
        }
      },
      slots: {
        default: '<p>Despierten brujas</p>'
      }
    })

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('El Alba')
    expect(wrapper.text()).toContain('Despierten brujas')

    await wrapper.get('button[aria-label="Cerrar"]').trigger('click')
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('does not close on backdrop or render close button when closable is false', async () => {
    const wrapper = mount(SalModal, {
      props: {
        open: true,
        closable: false,
        title: 'Secreto'
      },
      slots: {
        default: '<p>Oculto</p>'
      }
    })

    expect(wrapper.find('button[aria-label="Cerrar"]').exists()).toBe(false)

    await wrapper.get('.sal-modal__backdrop').trigger('click')
    expect(wrapper.emitted('update:open')).toBeUndefined()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
  })
})
