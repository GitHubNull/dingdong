import { describe, expect, it } from 'vitest'

import { NODE_KINDS } from '@/services/api/pipelineTypes'
import { NODE_CATEGORIES, NODE_KIND_META } from './nodeCatalog'

describe('nodeCatalog 分类', () => {
  it('每个节点类别恰好出现在一个分类中且没有多余项', () => {
    const inCategories = NODE_CATEGORIES.flatMap((category) => category.kinds)
    expect([...inCategories].sort()).toEqual([...NODE_KINDS].sort())
    expect(new Set(inCategories).size).toBe(NODE_KINDS.length)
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
