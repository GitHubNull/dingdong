// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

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

vi.mock('@/stores/scope', () => ({
  scopeStore: {
    saved: { value: { includes: [], excludes: [] } },
    load: vi.fn()
  }
}))

import AdvancedMetadataFilterForm from './AdvancedMetadataFilterForm.vue'
import { createDefaultFilterConfig, normalizeFilterConfig } from './filterFormUtils'

const stubs = {
  GButton: true,
  GCheckbox: true,
  GInput: {
    props: ['label', 'modelValue', 'placeholder'],
    template: '<div class="field-stub" :data-label="label" />'
  },
  GMultiSelect: {
    props: ['label', 'modelValue', 'options', 'placeholder'],
    template: '<div class="field-stub" :data-label="label" />'
  },
  GNumberInput: true,
  GSelect: {
    props: ['label', 'modelValue', 'options'],
    template: '<div class="field-stub" :data-label="label" />'
  }
}

function labels(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.field-stub').map(node => node.attributes('data-label'))
}

describe('AdvancedMetadataFilterForm surface', () => {
  it('hides source and plugin filters on HTTP history', () => {
    const wrapper = mount(AdvancedMetadataFilterForm, {
      props: {
        modelValue: normalizeFilterConfig({ source: 'plugin', pluginName: 'scanner' })
      },
      global: { stubs }
    })
    const visible = labels(wrapper)
    expect(visible).toContain('filter.meta.method')
    expect(visible).toContain('filter.meta.statusGroup')
    expect(visible).not.toContain('filter.meta.source')
    expect(visible).not.toContain('filter.meta.pluginName')
  })

  it('shows source on traffic logs and plugin name only for plugin source', async () => {
    const wrapper = mount(AdvancedMetadataFilterForm, {
      props: {
        modelValue: normalizeFilterConfig({ source: 'plugin', pluginName: 'scanner' }),
        surface: 'traffic'
      },
      global: { stubs }
    })
    expect(labels(wrapper)).toContain('filter.meta.source')
    expect(labels(wrapper)).toContain('filter.meta.pluginName')

    await wrapper.setProps({
      modelValue: normalizeFilterConfig({ ...createDefaultFilterConfig(), source: 'proxy' })
    })
    await nextTick()
    expect(labels(wrapper)).toContain('filter.meta.source')
    expect(labels(wrapper)).not.toContain('filter.meta.pluginName')
  })
})
