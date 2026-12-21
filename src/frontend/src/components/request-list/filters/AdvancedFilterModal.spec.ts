// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'

const mocks = vi.hoisted(() => ({
  validateFilterMatchConfig: vi.fn(),
  openFileDialog: vi.fn(),
  readTextFile: vi.fn(),
  saveBinaryFile: vi.fn(),
  goPrepareForApply: vi.fn()
}))

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return {
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
    createI18n: () => ({ global: { t, locale: { value: 'zh-CN' } }, install: () => {} })
  }
})

vi.mock('@/services/api', () => ({ ipcApiService: mocks }))
vi.mock('@/stores/navigation', () => ({ navigationStore: { openModule: vi.fn() } }))

import AdvancedFilterModal from './AdvancedFilterModal.vue'
import { normalizeFilterConfig } from './filterFormUtils'

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {}
}

const MetadataStub = defineComponent({
  name: 'AdvancedMetadataFilterForm',
  props: ['modelValue', 'surface'],
  emits: ['update:modelValue', 'open-target'],
  template: '<div class="metadata-stub" :data-surface="surface" />'
})

const GoStub = defineComponent({
  name: 'GoScriptFilterEditor',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup(_props, { expose }) {
    expose({ prepareForApply: () => mocks.goPrepareForApply() })
    return () => h('div', { class: 'go-stub' })
  }
})

const stubs = {
  GModal: {
    props: ['modelValue', 'title'],
    template: '<div v-if="modelValue" class="modal-stub"><slot /><slot name="footer" /></div>'
  },
  AdvancedMetadataFilterForm: MetadataStub,
  AdvancedSearchFilterForm: true,
  GoScriptFilterEditor: GoStub
}

function mountModal(filters: ReturnType<typeof normalizeFilterConfig>, surface?: 'httpHistory' | 'traffic') {
  return mount(AdvancedFilterModal, {
    props: { modelValue: false, filters, ...(surface ? { surface } : {}) },
    global: { stubs }
  })
}

async function openModal(wrapper: ReturnType<typeof mountModal>) {
  await wrapper.setProps({ modelValue: true })
  await nextTick()
}

function tabLabels(wrapper: ReturnType<typeof mountModal>): string[] {
  return wrapper.findAll('.advanced-filter-tabs .g-tabs__nav-item').map(tab => tab.text())
}

function footerButton(wrapper: ReturnType<typeof mountModal>, text: string) {
  const button = wrapper.findAll('button').find(item => item.text().includes(text))
  if (!button) throw new Error(`button not found: ${text}`)
  return button
}

beforeEach(() => {
  Object.values(mocks).forEach(fn => fn.mockReset())
  mocks.goPrepareForApply.mockResolvedValue(undefined)
})

describe('AdvancedFilterModal tabs and surfaces', () => {
  it('renders settings, match and script tabs in order and restores the saved mode', async () => {
    const wrapper = mountModal(normalizeFilterConfig({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api' }
    }))
    await openModal(wrapper)

    expect(tabLabels(wrapper)).toEqual([
      'filter.modal.tabSettings',
      'filter.modal.tabMatch',
      'filter.modal.tabScript'
    ])
    expect(wrapper.get('.advanced-filter-tabs .g-tabs__nav-item--active').text())
      .toBe('filter.modal.tabMatch')
    expect((wrapper.get('#match-config-textarea').element as HTMLTextAreaElement).value).toBe('GET,,/api')
  })

  it('clears legacy source fields for HTTP history but keeps them for traffic logs', async () => {
    const filters = normalizeFilterConfig({ search: 'api', source: 'plugin', pluginName: 'scanner' })

    const history = mountModal(filters)
    await openModal(history)
    expect(history.get('.metadata-stub').attributes('data-surface')).toBe('httpHistory')
    await footerButton(history, 'filter.modal.apply').trigger('click')
    await flushPromises()
    expect(history.emitted('apply')?.[0]?.[0]).toMatchObject({
      advancedMode: 'settings',
      search: 'api',
      source: '',
      pluginName: ''
    })
    expect(history.emitted('update:modelValue')?.at(-1)).toEqual([false])

    const traffic = mountModal(filters, 'traffic')
    await openModal(traffic)
    expect(traffic.get('.metadata-stub').attributes('data-surface')).toBe('traffic')
    await footerButton(traffic, 'filter.modal.apply').trigger('click')
    await flushPromises()
    expect(traffic.emitted('apply')?.[0]?.[0]).toMatchObject({
      advancedMode: 'settings',
      search: 'api',
      source: 'plugin',
      pluginName: 'scanner'
    })
  })
})

describe('AdvancedFilterModal apply validation', () => {
  it('blocks match mode apply with line errors from the backend validator', async () => {
    mocks.validateFilterMatchConfig.mockResolvedValue({
      ruleCount: 0,
      errors: [{ line: 3, message: 'bad expression' }]
    })
    const wrapper = mountModal(normalizeFilterConfig({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api' }
    }))
    await openModal(wrapper)
    await footerButton(wrapper, 'filter.modal.apply').trigger('click')
    await flushPromises()
    await nextTick()

    const errors = wrapper.get('.validation-errors')
    expect(errors.text()).toContain('filter.modal.fixErrors')
    expect(errors.text()).toContain('filter.match.lineError:{"line":3,"message":"bad expression"}')
    expect(wrapper.emitted('apply')).toBeUndefined()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('applies match mode with enabled match config after successful validation', async () => {
    mocks.validateFilterMatchConfig.mockResolvedValue({ ruleCount: 2, errors: [] })
    const wrapper = mountModal(normalizeFilterConfig({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api' }
    }))
    await openModal(wrapper)
    await footerButton(wrapper, 'filter.modal.apply').trigger('click')
    await flushPromises()

    expect(wrapper.find('.validation-errors').exists()).toBe(false)
    expect(wrapper.emitted('apply')?.[0]?.[0]).toMatchObject({
      advancedMode: 'match',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api', ruleCount: 2 }
    })
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false])
  })

  it('surfaces script sync failures and applies script mode once syncing succeeds', async () => {
    mocks.goPrepareForApply.mockRejectedValueOnce(new Error('sync failed'))
    const wrapper = mountModal(normalizeFilterConfig({
      advancedMode: 'script',
      script: { enabled: true, source: 'return true' }
    }))
    await openModal(wrapper)
    expect(wrapper.get('.advanced-filter-tabs .g-tabs__nav-item--active').text())
      .toBe('filter.modal.tabScript')

    await footerButton(wrapper, 'filter.modal.apply').trigger('click')
    await flushPromises()
    expect(wrapper.get('.validation-errors').text())
      .toContain('filter.modal.syncScriptFailed:{"message":"sync failed"}')
    expect(wrapper.emitted('apply')).toBeUndefined()

    await footerButton(wrapper, 'filter.modal.apply').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('apply')?.[0]?.[0]).toMatchObject({
      advancedMode: 'script',
      script: { enabled: true, source: 'return true' }
    })
  })
})
