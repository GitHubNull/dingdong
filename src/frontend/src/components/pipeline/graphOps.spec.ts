import { describe, expect, it } from 'vitest'

import {
  defaultGraph,
  defaultNode,
  defaultPipelineConfig,
  type PipelineConfig
} from '@/services/api/pipelineTypes'
import {
  createGraph,
  duplicateGraph,
  enforceExclusiveEnabled,
  filterGraphs,
  nextGraphName,
  removeGraph,
  setGraphEnabled,
  setGraphHook
} from './graphOps'

function seedConfig(): PipelineConfig {
  const config = defaultPipelineConfig()
  const a = defaultGraph('preSend')
  a.name = '发送前-1'
  a.nodes = [
    { ...defaultNode('inject'), id: 'n1' },
    { ...defaultNode('encode'), id: 'n2' }
  ]
  a.edges = [{ from: 'n1', to: 'n2' }]
  const b = defaultGraph('preDisplay')
  b.name = '显示前-1'
  config.graphs.push(a, b)
  return config
}

describe('graphOps', () => {
  it('createGraph 按前缀最大序号递增，跳过已删除留下的空档冲突', () => {
    const config = seedConfig()
    config.graphs.push({ ...defaultGraph('preSend'), name: '发送前-3' })
    const created = createGraph(config, 'preSend', '发送前')
    expect(created.hook).toBe('preSend')
    expect(created.name).toBe('发送前-4')
    expect(config.graphs.at(-1)?.id).toBe(created.id)
    expect(nextGraphName(config, '发送前')).toBe('发送前-5')
  })

  it('duplicateGraph 生成新图与节点 ID、重映射连线并插入原图之后', () => {
    const config = seedConfig()
    const source = config.graphs[0]
    const copy = duplicateGraph(config, source.id, ' 副本')
    expect(copy).not.toBeNull()
    expect(config.graphs[1]).toBe(copy)
    expect(copy!.id).not.toBe(source.id)
    expect(copy!.name).toBe('发送前-1 副本')
    expect(copy!.nodes.map((node) => node.id)).not.toEqual(source.nodes.map((node) => node.id))
    expect(copy!.edges).toEqual([
      { from: copy!.nodes[0].id, to: copy!.nodes[1].id }
    ])
    expect(source.nodes[0].id).toBe('n1')
    const again = duplicateGraph(config, source.id, ' 副本')
    expect(again!.name).toBe('发送前-1 副本 2')
  })

  it('duplicateGraph 对不存在的图返回 null', () => {
    const config = seedConfig()
    expect(duplicateGraph(config, 'missing', ' 副本')).toBeNull()
  })

  it('duplicateGraph 保留多端口连线的 fromPort', () => {
    const config = seedConfig()
    const source = config.graphs[0]
    source.edges = [{ from: 'n1', to: 'n2', fromPort: 2 }]
    const copy = duplicateGraph(config, source.id, ' 副本')!
    expect(copy.edges).toEqual([{ from: copy.nodes[0].id, to: copy.nodes[1].id, fromPort: 2 }])
  })

  it('removeGraph 删除选中图时选中相邻图，未选中时不改选中态', () => {
    const config = seedConfig()
    const [first, second] = config.graphs
    expect(removeGraph(config, first.id, first.id)).toBe(second.id)
    expect(config.graphs).toHaveLength(1)
    expect(removeGraph(config, 'missing', second.id)).toBe(second.id)
    const third = defaultGraph('preDisplay')
    const extra = defaultGraph('postReceive')
    config.graphs.push(third, extra)
    expect(removeGraph(config, extra.id, second.id)).toBe(second.id)
    expect(removeGraph(config, second.id, second.id)).toBe(third.id)
    expect(removeGraph(config, third.id, third.id)).toBe('')
  })

  it('filterGraphs 按名称/ID 大小写不敏感过滤，空查询返回原列表', () => {
    const config = seedConfig()
    expect(filterGraphs(config.graphs, '')).toHaveLength(2)
    expect(filterGraphs(config.graphs, '  发送前 ').map((g) => g.name)).toEqual(['发送前-1'])
    const byId = filterGraphs(config.graphs, config.graphs[1].id.slice(0, 8).toUpperCase())
    expect(byId.map((g) => g.id)).toEqual([config.graphs[1].id])
    expect(filterGraphs(config.graphs, '不存在')).toEqual([])
  })
})

describe('钩子启用互斥', () => {
  it('createGraph 不抢占：同钩子已有启用图时新图默认停用', () => {
    const config = seedConfig()
    config.graphs[0].enabled = true
    const created = createGraph(config, 'preSend', '发送前')
    expect(created.enabled).toBe(false)
    const other = createGraph(config, 'postReceive', '接收后')
    expect(other.enabled).toBe(true)
  })

  it('duplicateGraph 副本恒为停用', () => {
    const config = seedConfig()
    config.graphs[0].enabled = true
    const copy = duplicateGraph(config, config.graphs[0].id, ' 副本')
    expect(copy!.enabled).toBe(false)
  })

  it('setGraphEnabled 启用时停用同钩子其他图，停用只关自身', () => {
    const config = seedConfig()
    const [a] = config.graphs
    const second = defaultGraph('preSend')
    config.graphs.push(second)
    const disabled = setGraphEnabled(config, second.id, true)
    expect(disabled).toEqual([a.id])
    expect(a.enabled).toBe(false)
    expect(second.enabled).toBe(true)
    // 停用 second 不影响别的图
    expect(setGraphEnabled(config, second.id, false)).toEqual([])
    expect(second.enabled).toBe(false)
    // 不同钩子互不影响
    const display = defaultGraph('preDisplay')
    display.enabled = true
    config.graphs.push(display)
    expect(setGraphEnabled(config, a.id, true)).toEqual([])
    expect(display.enabled).toBe(true)
  })

  it('setGraphHook 移动启用图时停用目标钩子原启用图', () => {
    const config = seedConfig()
    const [a, b] = config.graphs
    a.enabled = true
    b.enabled = true
    const disabled = setGraphHook(config, a.id, 'preDisplay')
    expect(disabled).toEqual([b.id])
    expect(b.enabled).toBe(false)
    expect(a.hook).toBe('preDisplay')
    expect(a.enabled).toBe(true)
  })
})

describe('manual 钩子豁免互斥', () => {
  it('createGraph 在 manual 下新建默认启用，不受已有 manual 图影响', () => {
    const config = seedConfig()
    const first = createGraph(config, 'manual', '手动执行')
    expect(first.enabled).toBe(true)
    const second = createGraph(config, 'manual', '手动执行')
    expect(second.enabled).toBe(true)
    expect(first.enabled).toBe(true)
  })

  it('setGraphEnabled 启用/停用 manual 图不停用其他图', () => {
    const config = seedConfig()
    const first = createGraph(config, 'manual', '手动执行')
    const second = createGraph(config, 'manual', '手动执行')
    second.enabled = false
    expect(setGraphEnabled(config, second.id, true)).toEqual([])
    expect(first.enabled).toBe(true)
    expect(second.enabled).toBe(true)
    // 停用 manual 图也不影响其他
    expect(setGraphEnabled(config, first.id, false)).toEqual([])
    expect(second.enabled).toBe(true)
  })

  it('setGraphHook 移入 manual 不停用同钩子 manual；从 manual 移入自动钩子仍互斥', () => {
    const config = seedConfig()
    const manualA = createGraph(config, 'manual', '手动执行')
    const manualB = createGraph(config, 'manual', '手动执行')
    expect(setGraphHook(config, manualB.id, 'manual')).toEqual([])
    expect(manualA.enabled && manualB.enabled).toBe(true)
    // 从 manual 移入自动钩子（启用态）仍按互斥处理：停用目标钩子原启用图，不影响其他 manual
    const autoGraph = config.graphs[0]
    expect(autoGraph.hook).toBe('preSend')
    autoGraph.enabled = true
    expect(setGraphHook(config, manualB.id, 'preSend')).toEqual([autoGraph.id])
    expect(autoGraph.enabled).toBe(false)
    expect(manualA.enabled).toBe(true)
    expect(manualB.enabled).toBe(true)
    // 另一张启用图移入同一自动钩子：停用原启用图（互斥仍生效）
    const disabled = setGraphHook(config, manualA.id, 'preSend')
    expect(disabled).toEqual([manualB.id])
    expect(manualB.enabled).toBe(false)
    expect(manualA.enabled).toBe(true)
    // 移到 manual 不触发互斥：恢复启用后移入 manual 不影响其他
    manualB.enabled = true
    expect(setGraphHook(config, manualB.id, 'manual')).toEqual([])
    expect(manualA.enabled && manualB.enabled).toBe(true)
  })
})

describe('manual 互斥激活模式', () => {
  it('exclusive 下 createGraph 新建启用手动图顶替同组其他启用图', () => {
    const config = seedConfig()
    config.manualActivation = 'exclusive'
    const first = createGraph(config, 'manual', '手动执行')
    const second = createGraph(config, 'manual', '手动执行')
    expect(second.enabled).toBe(true)
    expect(first.enabled).toBe(false)
  })

  it('exclusive 下 setGraphEnabled 启用手动图顶替其他 manual；停用只关自身', () => {
    const config = seedConfig()
    config.manualActivation = 'exclusive'
    const first = createGraph(config, 'manual', '手动执行')
    const second = createGraph(config, 'manual', '手动执行')
    expect(first.enabled).toBe(false)
    const disabled = setGraphEnabled(config, first.id, true)
    expect(disabled).toEqual([second.id])
    expect(first.enabled).toBe(true)
    expect(second.enabled).toBe(false)
    expect(setGraphEnabled(config, first.id, false)).toEqual([])
  })

  it('exclusive 下 setGraphHook 启用图移入 manual 顶替原启用手动图', () => {
    const config = seedConfig()
    config.manualActivation = 'exclusive'
    const manual = createGraph(config, 'manual', '手动执行')
    const auto = config.graphs[0]
    auto.enabled = true
    const disabled = setGraphHook(config, auto.id, 'manual')
    expect(disabled).toEqual([manual.id])
    expect(manual.enabled).toBe(false)
    expect(auto.hook).toBe('manual')
    expect(auto.enabled).toBe(true)
  })

  it('exclusive 下 enforceExclusiveEnabled 只保留第一张启用手动图', () => {
    const config = seedConfig()
    config.manualActivation = 'exclusive'
    const first = createGraph(config, 'manual', '手动执行')
    const second = createGraph(config, 'manual', '手动执行')
    first.enabled = true
    second.enabled = true
    enforceExclusiveEnabled(config)
    expect(first.enabled).toBe(true)
    expect(second.enabled).toBe(false)
  })
})
