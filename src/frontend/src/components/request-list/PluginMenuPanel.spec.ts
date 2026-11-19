// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import PluginMenuPanel from './PluginMenuPanel.vue'
import type { PluginMenuNode } from './pluginSendMenuModel'

function target(actionId: string, overrides: Partial<PluginSendTarget> = {}): PluginSendTarget {
  return {
    pluginId: 'p1',
    pluginName: 'SQLMap',
    actionId,
    label: actionId,
    name: `SQLMap · ${actionId}`,
    group: null,
    icon: 'bug',
    singleSelectionOnly: false,
    openWorkspace: false,
    hasUi: true,
    ...overrides
  }
}

function anchor(): HTMLElement {
  const element = document.createElement('div')
  element.getBoundingClientRect = () =>
    ({ left: 100, right: 200, top: 100, bottom: 120, width: 100, height: 20, x: 100, y: 100 }) as DOMRect
  document.body.appendChild(element)
  return element
}

function mountPanel(nodes: PluginMenuNode[], header = { name: 'SQLMap', icon: 'bug' }) {
  return mount(PluginMenuPanel, {
    props: { nodes, header, anchorEl: anchor() },
    global: { plugins: [i18n] }
  })
}

describe('PluginMenuPanel', () => {
  it('renders header, group rows and truncated leaf items with tooltips', () => {
    const wrapper = mountPanel([
      {
        kind: 'submenu',
        key: 'plugin:p1:group:扫描',
        label: '扫描',
        children: [
          {
            kind: 'leaf',
            key: 'plugin:p1:action:a',
            label: '发送到 SQLMap WebUI',
            target: target('a', { label: '发送到 SQLMap WebUI', hint: { scanable: 2, total: 3 } })
          }
        ]
      },
      { kind: 'leaf', key: 'plugin:p1:action:b', label: '复制命令', target: target('b') }
    ])

    expect(wrapper.text()).toContain('SQLMap')
    expect(wrapper.text()).toContain('扫描')
    const leaf = wrapper.find('button[title="复制命令"]')
    expect(leaf.exists()).toBe(true)
    expect(leaf.find('span.truncate').exists()).toBe(true)

    const group = wrapper.find('button[aria-haspopup="menu"]')
    expect(group.attributes('aria-expanded')).toBe('false')
  })

  it('emits the matching target when a leaf is clicked', async () => {
    const leafTarget = target('a', { label: '发送到 SQLMap WebUI' })
    const wrapper = mountPanel([
      { kind: 'leaf', key: 'plugin:p1:action:a', label: leafTarget.label, target: leafTarget }
    ])

    await wrapper.find('button[title="发送到 SQLMap WebUI"]').trigger('click')
    expect(wrapper.emitted('send')?.[0]?.[0]).toEqual(leafTarget)
  })

  it('opens a nested panel on hover and shows the scanable badge', async () => {
    const wrapper = mountPanel([
      {
        kind: 'submenu',
        key: 'plugin:p1:group:扫描',
        label: '扫描',
        children: [
          {
            kind: 'leaf',
            key: 'plugin:p1:action:a',
            label: '发送到 SQLMap WebUI',
            target: target('a', {
              label: '发送到 SQLMap WebUI',
              hint: { scanable: 2, total: 3 }
            })
          }
        ]
      }
    ])

    const group = wrapper.find('button[aria-haspopup="menu"]')
    await wrapper.find('[data-menu-key="plugin:p1:group:扫描"]').trigger('mouseenter')
    expect(group.attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('发送到 SQLMap WebUI')
    expect(wrapper.text()).toContain('2/3 可扫描')
  })
})
