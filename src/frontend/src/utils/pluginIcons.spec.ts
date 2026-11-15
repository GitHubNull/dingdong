import { describe, expect, it } from 'vitest'

import { DD_ICON_NAMES_PLUGIN } from '@/components/ui/icon'
import { isDdIconName } from '@/components/ui/icon/ddIconRegistry'
import { pluginBadgeColor, pluginIconComponent, pluginIconName, pluginInitial } from './pluginIcons'

describe('pluginIcons', () => {
  it('后端 UI_ICONS 全部 20 个键都有 DdIcon 映射', () => {
    const keys = [
      'puzzle', 'shield', 'bug', 'search', 'eye',
      'lock', 'key', 'code', 'database', 'globe',
      'robot', 'wand', 'filter', 'flag', 'tools',
      'chart', 'file', 'link', 'flash', 'fire'
    ]
    for (const key of keys) {
      const name = pluginIconName(key)
      expect(name, key).toBeTruthy()
      expect(isDdIconName(name!), key).toBe(true)
    }
  })

  it('插件图标名称全部登记在 PLUGIN 清单中（与后端键一一对应）', () => {
    const pluginNames = DD_ICON_NAMES_PLUGIN.map((n) => n.replace(/^dd-/, ''))
    for (const short of pluginNames) {
      expect(pluginIconName(short), short).toBe(`dd-${short}`)
    }
  })

  it('未识别或空 icon 返回 null', () => {
    expect(pluginIconName('nope')).toBeNull()
    expect(pluginIconName('')).toBeNull()
    expect(pluginIconName(null)).toBeNull()
    expect(pluginIconName(undefined)).toBeNull()
    expect(pluginIconComponent('nope')).toBeNull()
  })

  it('pluginIconComponent 返回可渲染组件', () => {
    const component = pluginIconComponent('bug')
    expect(component).toBeTruthy()
    expect(component).toBe(pluginIconComponent('bug'))
  })

  it('pluginInitial 取首字符（兼容中文），空名称兜底问号', () => {
    expect(pluginInitial('Alpha')).toBe('A')
    expect(pluginInitial(' 中文插件')).toBe('中')
    expect(pluginInitial('')).toBe('?')
  })

  it('pluginBadgeColor 同一插件名颜色稳定且在调色板内', () => {
    const color = pluginBadgeColor('Alpha')
    expect(pluginBadgeColor('Alpha')).toBe(color)
    expect(color).toMatch(/^#[0-9a-f]{6}$/)
  })
})
