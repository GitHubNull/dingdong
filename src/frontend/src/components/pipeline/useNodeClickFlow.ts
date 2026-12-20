/** 节点点击流动预览：单击/双击节点点亮其前后关联边，约 3 秒后自动停止。 */

import { reactive } from 'vue'

export const NODE_CLICK_FLOW_MS = 3000

interface ClickFlow {
  seq: number
}

const flows = reactive(new Map<string, ClickFlow>())
const timers = new Map<string, ReturnType<typeof setTimeout>>()
let seq = 0

function trigger(nodeIds: string[], durationMs = NODE_CLICK_FLOW_MS): void {
  for (const id of nodeIds) {
    if (!id) continue
    const nodeSeq = ++seq
    flows.set(id, { seq: nodeSeq })
    const previous = timers.get(id)
    if (previous) clearTimeout(previous)
    const timer = setTimeout(() => {
      if (timers.get(id) === timer) timers.delete(id)
      if (flows.get(id)?.seq === nodeSeq) flows.delete(id)
    }, durationMs)
    timers.set(id, timer)
  }
}

function clear(): void {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  flows.clear()
}

function seqFor(...nodeIds: string[]): number {
  let max = 0
  for (const id of nodeIds) {
    const flow = flows.get(id)
    if (flow && flow.seq > max) max = flow.seq
  }
  return max
}

function isFlowing(...nodeIds: string[]): boolean {
  return seqFor(...nodeIds) > 0
}

export function useNodeClickFlow() {
  return { trigger, clear, seqFor, isFlowing }
}
