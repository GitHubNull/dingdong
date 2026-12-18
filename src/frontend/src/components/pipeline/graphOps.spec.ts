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
  filterGraphs,
  nextGraphName,
  removeGraph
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
