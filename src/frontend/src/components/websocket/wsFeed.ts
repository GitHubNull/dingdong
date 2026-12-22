import type { WebSocketMessage } from '@/services/api'

/** 帧是否匹配当前方向（c2s/s2c）与帧类型筛选。 */
export function frameMatchesFilters(
  frame: WebSocketMessage,
  direction: string,
  frameType: string
): boolean {
  if (direction && (frame.direction === 'outgoing' ? 'c2s' : 's2c') !== direction) return false
  if (frameType && frame.type !== frameType) return false
  return true
}

/** 将新帧按 id 倒序前插到列表并按页大小截断（按 id 去重）。 */
export function mergeFrameRows(
  rows: WebSocketMessage[],
  incoming: WebSocketMessage[],
  limit: number
): WebSocketMessage[] {
  const known = new Set(rows.map((row) => row.id))
  const fresh = incoming.filter((frame) => !known.has(frame.id))
  if (fresh.length === 0) return rows
  return [...fresh, ...rows].sort((a, b) => b.id - a.id).slice(0, limit)
}
