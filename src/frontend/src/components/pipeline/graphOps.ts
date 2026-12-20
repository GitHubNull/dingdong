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
import { migrateGraph } from './graphBoundary'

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

/** 在指定钩子下新建图并追加到草稿，返回新图（选中由调用方处理）。
 * 钩子启用互斥：同钩子已有启用图时新图默认停用，避免新建空图抢占生效；
 * 手动执行图默认启用：多选激活下不互斥，互斥激活下顶替同组其他启用手动图。 */
export function createGraph(
  config: PipelineConfig,
  hook: HookPoint,
  baseName: string
): PipelineGraph {
  const graph = defaultGraph(hook)
  graph.name = nextGraphName(config, baseName)
  graph.enabled = hook === 'manual' ? true : !config.graphs.some((item) => item.hook === hook && item.enabled)
  migrateGraph(graph)
  config.graphs.push(graph)
  if (graph.enabled && hook === 'manual' && config.manualActivation === 'exclusive') {
    for (const other of config.graphs) {
      if (other.id !== graph.id && other.hook === 'manual' && other.enabled) other.enabled = false
    }
  }
  return graph
}

/** 深拷贝整张图为副本（图与节点全部换发新 ID 并重映射连线），插入到原图之后。
 * 副本恒为停用（enabled=false），避免复制即抢占同钩子生效图。 */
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
  copy.enabled = false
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
    .map((edge) => ({
      from: idMap.get(edge.from)!,
      to: idMap.get(edge.to)!,
      fromPort: edge.fromPort
    }))
  config.graphs.splice(index + 1, 0, copy)
  return copy
}

/** 该图是否参与启用互斥：自动钩子恒互斥；manual 图仅在互斥激活模式下互斥。 */
function isExclusiveHook(config: PipelineConfig, hook: HookPoint): boolean {
  return hook !== 'manual' || config.manualActivation === 'exclusive'
}

/** 钩子启用互斥：启用 G 时停用同钩子其他图；停用只关 G。返回被停用的图 ID。
 * 手动执行图默认不互斥；互斥激活模式下同样顶替同组其他启用手动图。 */
export function setGraphEnabled(
  config: PipelineConfig,
  graphId: string,
  enabled: boolean
): string[] {
  const graph = config.graphs.find((item) => item.id === graphId)
  if (!graph) return []
  const disabled: string[] = []
  if (enabled && isExclusiveHook(config, graph.hook)) {
    for (const other of config.graphs) {
      if (other.id !== graphId && other.hook === graph.hook && other.enabled) {
        other.enabled = false
        disabled.push(other.id)
      }
    }
  }
  graph.enabled = enabled
  return disabled
}

/** 调整图钩子；启用图移入已有启用图的互斥钩子时，停用目标钩子原启用图；
 * 目标为 manual 时按激活模式决定是否互斥。来源为 manual 移入非 manual 启用态时按互斥规则处理。 */
export function setGraphHook(config: PipelineConfig, graphId: string, hook: HookPoint): string[] {
  const graph = config.graphs.find((item) => item.id === graphId)
  if (!graph) return []
  const disabled: string[] = []
  if (graph.enabled && isExclusiveHook(config, hook)) {
    for (const other of config.graphs) {
      if (other.id !== graphId && other.hook === hook && other.enabled) {
        other.enabled = false
        disabled.push(other.id)
      }
    }
  }
  graph.hook = hook
  return disabled
}

/** 防御性互斥归一：每钩子保留第一张启用图（加载旧草稿/导入合并兜底）；
 * manual 默认不互斥，互斥激活模式下同样只保留第一张启用手动图。 */
export function enforceExclusiveEnabled(config: PipelineConfig): PipelineConfig {
  const seen = new Set<HookPoint>()
  for (const graph of config.graphs) {
    if (!graph.enabled || !isExclusiveHook(config, graph.hook)) continue
    if (seen.has(graph.hook)) graph.enabled = false
    else seen.add(graph.hook)
  }
  return config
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
