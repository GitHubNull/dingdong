// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/i18n'
import { navigationStore } from '@/stores/navigation'
import { pluginsStore } from '@/stores/plugins'
import PluginTabSidebar from './PluginTabSidebar.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  ensureLoaded: vi.fn().mockResolvedValue(undefined),
  subscribe: vi.fn()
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

function plugin(overrides: Record<string, unknown>): any {
  return {
    id: 'p1',
    name: 'Alpha',
    version: '1.0.0',
    description: '',
    author: '',
    hooks: ['onRequest'],
    scopes: ['proxy'],
    priority: 10,
    enabled: true,
    status: 'stopped',
    lastError: null,
    hasUi: false,
    hasConfigSchema: false,
    actions: [],
    ...overrides
  }
}

function mountSidebar() {
  return mount(PluginTabSidebar, { global: { plugins: [i18n] } })
}

beforeEach(() => {
  navigationStore.activePluginTab.value = ''
  pluginsStore.plugins.value = []
  mocks.ensureLoaded.mockClear()
  mocks.subscribe.mockClear()
})

describe('PluginTabSidebar', () => {
  it('只列出带界面或带配置表单的插件，其余忽略', () => {
    pluginsStore.plugins.value = [
      plugin({ id: 'ui', name: 'WithUi', hasUi: true }),
      plugin({ id: 'cfg', name: 'WithConfig', hasConfigSchema: true }),
      plugin({ id: 'hook', name: 'HooksOnly' })
    ]
    const wrapper = mountSidebar()
    const entries = wrapper.findAll('.plugin-entry')
    expect(entries).toHaveLength(2)
    expect(wrapper.text()).toContain('WithUi')
    expect(wrapper.text()).toContain('WithConfig')
    expect(wrapper.text()).not.toContain('HooksOnly')
  })

  it('图标缺省时用名称首字符徽标兜底，声明图标时渲染 Remix 图标', () => {
    pluginsStore.plugins.value = [
      plugin({ id: 'a', name: 'Alpha', hasUi: true }),
      plugin({ id: 'b', name: 'Bravo', hasUi: true, icon: 'bug' })
    ]
    const wrapper = mountSidebar()
    const icons = wrapper.findAll('.entry-icon')
    expect(icons[0]!.text()).toBe('A')
    expect(icons[0]!.attributes('style')).toContain('background-color')
    expect(icons[1]!.text()).toBe('')
    expect(icons[1]!.find('svg').exists()).toBe(true)
  })

  it('点击入口切换到对应插件工作区', async () => {
    pluginsStore.plugins.value = [plugin({ id: 'p1', name: 'Alpha', hasUi: true })]
    const wrapper = mountSidebar()
    await wrapper.find('.plugin-entry').trigger('click')
    expect(navigationStore.activePluginTab.value).toBe('p1')
    expect(wrapper.find('.plugin-entry').classes()).toContain('active')
  })

  it('禁用插件置灰但保留入口', () => {
    pluginsStore.plugins.value = [plugin({ id: 'p1', name: 'Alpha', hasUi: true, enabled: false })]
    const wrapper = mountSidebar()
    expect(wrapper.find('.plugin-entry').classes()).toContain('disabled')
  })

  it('插件都没有界面时显示空态，挂载时加载并订阅', () => {
    pluginsStore.plugins.value = [plugin({ id: 'h', name: 'HooksOnly' })]
    const wrapper = mountSidebar()
    expect(wrapper.text()).toContain('暂无带界面的插件')
    expect(mocks.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(mocks.subscribe).toHaveBeenCalledTimes(1)
  })
})
