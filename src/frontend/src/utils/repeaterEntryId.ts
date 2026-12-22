/**
 * 重放条目前端唯一 id：每次「发送到重放」都新建条目（允许重复），与后端请求 id 解耦；
 * 原始后端请求 id 另存于 RequestItem.sourceRequestId。
 * 同一毫秒内连续创建时时间戳单调递增，保证 id 同时可用于稳定的发送先后排序。
 */
let lastEntryTimestamp = 0

export function newRepeaterEntryId(prefix = 'repeater'): string {
  const now = Date.now()
  lastEntryTimestamp = now > lastEntryTimestamp ? now : lastEntryTimestamp + 1
  return `${prefix}-${lastEntryTimestamp}-${Math.random().toString(36).slice(2, 8)}`
}

/** 从条目标识解析创建时间（毫秒）；旧格式或无时间戳的 id 返回 null。 */
export function repeaterEntryTimestamp(id: unknown): number | null {
  if (typeof id !== 'string') return null
  const match = /^[a-z]+-(\d+)-/.exec(id)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? value : null
}

/** 按条目创建时间升序排列（旧格式未知时间条目保持相对顺序排在最前）。 */
export function sortRepeaterTargets<T extends { id?: unknown }>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index, timestamp: repeaterEntryTimestamp(item.id) }))
    .sort((a, b) => {
      if (a.timestamp === null && b.timestamp !== null) return -1
      if (a.timestamp !== null && b.timestamp === null) return 1
      if (a.timestamp !== null && b.timestamp !== null && a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp
      }
      return a.index - b.index
    })
    .map((entry) => entry.item)
}

/** 合并重放目标（按 id 去重、按创建时间归一排序），返回新数组。 */
export function mergeRepeaterTargets<T extends { id?: unknown }>(
  current: T[],
  incoming: T[]
): T[] {
  if (!incoming.length) return current
  const knownIds = new Set(current.map((item) => String(item.id)))
  const fresh: T[] = []
  incoming.forEach((item) => {
    const id = String(item.id)
    if (knownIds.has(id)) return
    knownIds.add(id)
    fresh.push(item)
  })
  if (!fresh.length) return current
  return sortRepeaterTargets([...current, ...fresh])
}
