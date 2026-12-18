/**
 * 流水线图级操作（纯函数，直接改传入的 config 草稿）：
 * 新建/副本/删除/名称去重/关键字过滤，供左侧栏与图管理弹窗共用。
 */

import {
  defaultGraph,
  newId,
  type HookPoint,
  type PipelineConfig,
  type PipelineGraph
} from '@/services/api/pipelineTypes'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function uniqueName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  let index = 2
  while (taken.has(`${base} ${index}`)) index += 1
  return `${base} ${index}`
}

export function nextGraphName(config: PipelineConfig, baseName: string): string {
  const taken = new Set(config.graphs.map((graph) => graph.name || graph.id))
  const prefix = `${baseName}-`
  let max = 0
  for (const name of taken) {
    if (!name.startsWith(prefix)) continue
    const suffix = Number(name.slice(prefix.length))
    if (Number.isInteger(suffix) && suffix > max) max = suffix
  }
  let candidate = `${prefix}${max + 1}`
  while (taken.has(candidate)) {
    max += 1
    candidate = `${prefix}${max + 1}`
  }
  return candidate
}

/** 在指定钩子下新建图并追加到草稿，返回新图（选中由调用方处理）。 */
export function createGraph(
  config: PipelineConfig,
  hook: HookPoint,
  baseName: string
): PipelineGraph {
  const graph = defaultGraph(hook)
  graph.name = nextGraphName(config, baseName)
  config.graphs.push(graph)
  return graph
}

/** 深拷贝整张图为副本（图与节点全部换发新 ID 并重映射连线），插入到原图之后。 */
export function duplicateGraph(
  config: PipelineConfig,
  graphId: string,
  copySuffix: string
): PipelineGraph | null {
  const index = config.graphs.findIndex((graph) => graph.id === graphId)
  if (index < 0) return null
  const source = config.graphs[index]
  const copy = clone(source)
  copy.id = newId()
  const taken = new Set(config.graphs.map((graph) => graph.name || graph.id))
  copy.name = uniqueName(`${source.name || source.id}${copySuffix}`, taken)
  const idMap = new Map<string, string>()
  copy.nodes = copy.nodes.map((node) => {
    const id = newId()
    idMap.set(node.id, id)
    return { ...node, id }
  })
  copy.edges = copy.edges
    .filter((edge) => idMap.has(edge.from) && idMap.has(edge.to))
    .map((edge) => ({ from: idMap.get(edge.from)!, to: idMap.get(edge.to)! }))
  config.graphs.splice(index + 1, 0, copy)
  return copy
}

/** 删除图；若删的是当前选中图，选中相邻图（优先原位置，其次前一张）。 */
export function removeGraph(
  config: PipelineConfig,
  graphId: string,
  selectedGraphId: string
): string {
  const index = config.graphs.findIndex((graph) => graph.id === graphId)
  if (index < 0) return selectedGraphId
  config.graphs.splice(index, 1)
  if (selectedGraphId !== graphId) return selectedGraphId
  return (config.graphs[index] ?? config.graphs[index - 1])?.id ?? ''
}

/** 按关键字过滤图（大小写不敏感，匹配名称与 ID；空串返回全部）。 */
export function filterGraphs(graphs: PipelineGraph[], query: string): PipelineGraph[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return graphs
  return graphs.filter((graph) =>
    [graph.name, graph.id].some((field) => field.toLowerCase().includes(needle))
  )
}
