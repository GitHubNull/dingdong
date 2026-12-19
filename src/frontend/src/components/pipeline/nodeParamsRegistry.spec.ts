import { describe, expect, it } from 'vitest'

import { NODE_KINDS } from '@/services/api/pipelineTypes'
import { NODE_KIND_META, NODE_CATEGORIES, isBoundaryKind } from './nodeCatalog'
import { NODE_PARAMS_COMPONENTS } from './nodeParamsRegistry'
import { HELP_DOCS_EN, HELP_DOCS_ZH } from './helpDocs'

describe('nodeParamsRegistry', () => {
  it('全部 37 种节点都有参数组件、分类与元数据', () => {
    for (const kind of NODE_KINDS) {
      expect(NODE_PARAMS_COMPONENTS[kind], kind).toBeTruthy()
      expect(NODE_KIND_META[kind], kind).toBeTruthy()
    }
    // 边界锚点自动维护不进面板；其余类别恰好覆盖分类。
    const manualKinds = NODE_KINDS.filter((kind) => !isBoundaryKind(kind))
    const categorized = NODE_CATEGORIES.flatMap((category) => category.kinds)
    expect([...categorized].sort()).toEqual([...manualKinds].sort())
  })

  it('中英文帮助覆盖全部节点', () => {
    for (const kind of NODE_KINDS) {
      expect(
        HELP_DOCS_ZH.some((doc) => doc.id === `node-${kind}`),
        `zh ${kind}`
      ).toBe(true)
      expect(
        HELP_DOCS_EN.some((doc) => doc.id === `node-${kind}`),
        `en ${kind}`
      ).toBe(true)
    }
  })
})
