import { describe, expect, it } from 'vitest'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import { buildPluginSendMenu, type PluginMenuSubmenu } from './pluginSendMenuModel'

function target(
  actionId: string,
  overrides: Partial<PluginSendTarget> = {}
): PluginSendTarget {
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

function isSubmenu(node: { kind: string }): node is PluginMenuSubmenu {
  return node.kind === 'submenu'
}

describe('buildPluginSendMenu', () => {
  it('groups a single plugin by first appearance and keeps ungrouped leaves in place', () => {
    const model = buildPluginSendMenu(
      [
        target('a', { group: '扫描' }),
        target('b'),
        target('c', { group: '扫描' }),
        target('d', { group: '会话与 Header' })
      ],
      { selectionCount: 1, scanableCount: 1 }
    )
    expect(model.header).toEqual({ name: 'SQLMap', icon: 'bug' })
    expect(model.nodes.map((node) => node.key)).toEqual([
      'plugin:p1:group:扫描',
      'plugin:p1:action:b',
      'plugin:p1:group:会话与 Header'
    ])
    const scan = model.nodes[0]!
    expect(isSubmenu(scan)).toBe(true)
    if (isSubmenu(scan)) {
      expect(scan.children.map((node) => node.key)).toEqual([
        'plugin:p1:action:a',
        'plugin:p1:action:c'
      ])
    }
  })

  it('lists each plugin as a submenu when several plugins declare targets', () => {
    const model = buildPluginSendMenu(
      [
        target('a', { pluginId: 'p1', pluginName: 'SQLMap', group: '扫描' }),
        target('b', { pluginId: 'p2', pluginName: 'Demo', icon: null })
      ],
      { selectionCount: 1, scanableCount: 1 }
    )
    expect(model.header).toBeUndefined()
    expect(model.nodes).toHaveLength(2)
    expect(model.nodes[0]!.key).toBe('plugin:p1')
    expect(model.nodes[1]!.key).toBe('plugin:p2')
    expect(model.nodes[1]!.label).toBe('Demo')
    const demo = model.nodes[1]!
    expect(isSubmenu(demo)).toBe(true)
    if (isSubmenu(demo)) {
      expect(demo.children).toHaveLength(1)
      expect(demo.children[0]).toMatchObject({ kind: 'leaf', label: 'b' })
    }
  })

  it('drops single-selection-only actions and empty groups in multi-select', () => {
    const model = buildPluginSendMenu(
      [
        target('a', { group: '扫描' }),
        target('b', { group: '仅单选', singleSelectionOnly: true }),
        target('c')
      ],
      { selectionCount: 3, scanableCount: 2 }
    )
    expect(model.nodes.map((node) => node.key)).toEqual([
      'plugin:p1:group:扫描',
      'plugin:p1:action:c'
    ])
    const scan = model.nodes[0]!
    expect(isSubmenu(scan)).toBe(true)
    if (isSubmenu(scan)) {
      expect(scan.children[0]).toMatchObject({
        target: expect.objectContaining({
          actionId: 'a',
          hint: { scanable: 2, total: 3 }
        })
      })
    }
  })

  it('keeps single-selection-only actions and omits hints for single selection', () => {
    const model = buildPluginSendMenu(
      [target('a', { singleSelectionOnly: true })],
      { selectionCount: 1, scanableCount: 1 }
    )
    expect(model.nodes).toHaveLength(1)
    expect(model.nodes[0]).toMatchObject({
      kind: 'leaf',
      target: expect.objectContaining({ actionId: 'a', hint: undefined })
    })
  })

  it('returns an empty model when nothing is visible', () => {
    const model = buildPluginSendMenu([], { selectionCount: 1, scanableCount: 1 })
    expect(model.nodes).toEqual([])
    expect(model.header).toBeUndefined()
  })

  it('supports legacy fallback targets without groups', () => {
    const model = buildPluginSendMenu(
      [target('submitTask', { label: '提交任务', name: 'SQLMap' })],
      { selectionCount: 1, scanableCount: 1 }
    )
    expect(model.header).toEqual({ name: 'SQLMap', icon: 'bug' })
    expect(model.nodes).toHaveLength(1)
    expect(model.nodes[0]).toMatchObject({ kind: 'leaf', label: '提交任务' })
  })
})
