import { describe, expect, it } from 'vitest'

import { NODE_KINDS } from '@/services/api/pipelineTypes'
import { NODE_CATEGORIES, NODE_KIND_META, isBoundaryKind } from './nodeCatalog'

describe('nodeCatalog 分类', () => {
  it('每个可手动添加的节点类别恰好出现在一个分类中且没有多余项', () => {
    // 边界锚点（hookIn/hookOut）由系统自动维护，不进节点面板/右键子菜单。
    const manualKinds = NODE_KINDS.filter((kind) => !isBoundaryKind(kind))
    const inCategories = NODE_CATEGORIES.flatMap((category) => category.kinds)
    expect([...inCategories].sort()).toEqual([...manualKinds].sort())
    expect(new Set(inCategories).size).toBe(manualKinds.length)
  })

  it('分类 id 唯一且都有 i18n 标签键', () => {
    const ids = NODE_CATEGORIES.map((category) => category.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const category of NODE_CATEGORIES) {
      expect(category.kinds.length).toBeGreaterThan(0)
      expect(category.labelKey).toBe(`pipeline.node.categories.${category.id}`)
    }
  })

  it('每个 kind 都有图标与配色元数据', () => {
    for (const kind of NODE_KINDS) {
      const meta = NODE_KIND_META[kind]
      expect(meta).toBeTruthy()
      expect(meta.color).toMatch(/^#[0-9a-f]{6}$/i)
      expect(meta.dark).toMatch(/^#[0-9a-f]{6}$/i)
      expect(meta.icon).toBeTruthy()
    }
  })
})
