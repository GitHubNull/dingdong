// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/i18n'
import { pluginsStore } from '@/stores/plugins'
import PluginWorkspace from './PluginWorkspace.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  ensureLoaded: vi.fn().mockResolvedValue(undefined),
  subscribe: vi.fn(),
  getPluginConfig: vi.fn().mockResolvedValue({ greeting: 'hi' })
}))

vi.mock('@/stores/plugins', async () => {
  const { ref } = await import('vue')
  return {
    pluginsStore: {
      plugins: ref<any[]>([]),
      ensureLoaded: mocks.ensureLoaded,
      subscribe: mocks.subscribe
    }
  }
})

vi.mock('@/services/api', () => ({
  apiService: {
    getPluginConfig: mocks.getPluginConfig
  }
}))

function plugin(overrides: Record<string, unknown>): any {
  return {
    id: 'p1',
    name: 'Demo',
    version: '1.2.3',
    description: '',
    author: '',
    hooks: ['onRequest'],
    scopes: ['proxy'],
    priority: 10,
    enabled: true,
    status: 'running',
    lastError: null,
    hasUi: false,
    hasConfigSchema: false,
    actions: [],
    ...overrides
  }
}

const ConfigFormStub = {
  props: ['pluginId', 'schema', 'model'],
  template: '<div data-test="config-form" />'
}

function mountWorkspace(pluginId = 'p1') {
  return mount(PluginWorkspace, {
    global: {
      plugins: [i18n],
      stubs: {
        PluginUiFrame: { props: ['pluginId'], template: '<div data-test="ui-frame" />' },
        PluginConfigForm: ConfigFormStub
      }
    },
    props: { pluginId }
  })
}

beforeEach(() => {
  pluginsStore.plugins.value = []
  mocks.ensureLoaded.mockClear()
  mocks.subscribe.mockClear()
  mocks.getPluginConfig.mockClear()
})

describe('PluginWorkspace', () => {
  it('有自定义界面的插件渲染 iframe 工作区与身份栏', () => {
    pluginsStore.plugins.value = [plugin({ hasUi: true, icon: 'bug' })]
    const wrapper = mountWorkspace()
    expect(wrapper.find('.workspace-name').text()).toBe('Demo')
    expect(wrapper.find('.workspace-version').text()).toBe('v1.2.3')
    expect(wrapper.text()).toContain('运行中')
    expect(wrapper.find('[data-test="ui-frame"]').exists()).toBe(true)
    expect(wrapper.find('.fallback-hint').exists()).toBe(false)
    expect(mocks.getPluginConfig).not.toHaveBeenCalled()
  })

  it('无自定义界面但有 configSchema 时渲染兜底配置表单', async () => {
    pluginsStore.plugins.value = [
      plugin({
        hasConfigSchema: true,
        configSchema: { properties: { greeting: { type: 'string', label: 'Greeting' } } }
      })
    ]
    const wrapper = mountWorkspace()
    await flushPromises()
    expect(wrapper.find('.fallback-hint').exists()).toBe(true)
    const form = wrapper.findComponent(ConfigFormStub)
    expect(form.exists()).toBe(true)
    expect(form.props('pluginId')).toBe('p1')
    expect(mocks.getPluginConfig).toHaveBeenCalledWith('p1')
  })

  it('插件不存在时显示空态', () => {
    const wrapper = mountWorkspace('missing')
    expect(wrapper.text()).toContain('插件不存在或已移除')
    expect(mocks.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(mocks.subscribe).toHaveBeenCalledTimes(1)
  })
})
