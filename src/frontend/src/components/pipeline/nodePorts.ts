/**
 * 节点输出端口规格（前端镜像）：与后端 pipeline/node_kind.rs 的 output_ports 对齐。
 * 驱动 FlowNodeCard 多 Handle 渲染与连线的 fromPort 校验。
 */

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'

export interface NodePortSpec {
  port: number
  label: string
  /** vue-flow Handle id；端口 0 用 undefined（旧单端口无名 Handle 兼容）。 */
  handleId?: string
}

const MAX_OUTPUT_PORTS = 8

function pair(first: string, second: string): NodePortSpec[] {
  return [
    { port: 0, label: first },
    { port: 1, label: second, handleId: 'p-1' }
  ]
}

/** 计算节点当前参数下的输出端口列表；终点节点（debug/hookOut/comment）为空。 */
export function nodeOutputPorts(
  kind: PipelineNodeKind,
  params: Record<string, unknown>
): NodePortSpec[] {
  switch (kind) {
    case 'debug':
    case 'hookOut':
    case 'comment':
      return []
    case 'switch': {
      const rules = Array.isArray(params.rules) ? params.rules.length : 0
      const count = Math.min(rules, MAX_OUTPUT_PORTS)
      const ports: NodePortSpec[] = Array.from({ length: count }, (_, index) => ({
        port: index,
        label: `#${index + 1}`,
        handleId: index === 0 ? undefined : `p-${index}`
      }))
      if (params.otherwise === true && ports.length < MAX_OUTPUT_PORTS) {
        const port = ports.length
        ports.push({ port, label: 'otherwise', handleId: `p-${port}` })
      }
      return ports.length ? ports : [{ port: 0, label: '' }]
    }
    case 'function':
      return Array.from({ length: MAX_OUTPUT_PORTS }, (_, index) => ({
        port: index,
        label: `#${index + 1}`,
        handleId: index === 0 ? undefined : `p-${index}`
      }))
    case 'filter':
      return pair('pass', 'drop')
    case 'trigger':
      return pair('first', 'repeat')
    case 'timeRange':
      return pair('inside', 'outside')
    case 'httpIn':
      return pair('hit', 'miss')
    case 'httpRequest':
      return pair('2xx', 'non-2xx')
    case 'exec':
      return pair('ok', 'non-0')
    default:
      return [{ port: 0, label: '' }]
  }
}

/** 连线 sourceHandle（vue-flow Connection）→ fromPort；无名 Handle 为 0。 */
export function handleIdToPort(handleId: string | null | undefined): number {
  const match = handleId?.match(/^p-(\d+)$/)
  return match ? Number(match[1]) : 0
}

/** fromPort → vue-flow Handle id；0 端口用无名 Handle。 */
export function portToHandleId(fromPort: number): string | undefined {
  return fromPort > 0 ? `p-${fromPort}` : undefined
}
