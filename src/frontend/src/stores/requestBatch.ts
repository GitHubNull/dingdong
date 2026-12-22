import type { RequestItem } from '@/services/api'

export const MAX_CACHED_REQUESTS = 2000
export const CAPTURE_BATCH_DELAY_MS = 150

export interface RequestBatchBuffer {
  enqueue(request: RequestItem, flush: (batch: RequestItem[]) => void): void
}

/**
 * 将高频捕获事件合并为一批（150ms），避免每个请求都触发一次完整列表重排。
 * 同一批次内按 id 去重，语义与拆分前保持一致。
 */
export function createRequestBatchBuffer(): RequestBatchBuffer {
  let pending: RequestItem[] = []
  let flushHandle: ReturnType<typeof setTimeout> | null = null

  return {
    enqueue(request: RequestItem, flush: (batch: RequestItem[]) => void): void {
      if (pending.some(item => String(item.id) === String(request.id))) return
      pending.push(request)
      if (flushHandle !== null) return
      flushHandle = setTimeout(() => {
        const batch = pending
        pending = []
        flushHandle = null
        flush(batch)
      }, CAPTURE_BATCH_DELAY_MS)
    }
  }
}

/**
 * 新批次逆序插到列表头部，并按 id 去重后截断缓存上限。
 * O(n) 单次遍历：同 id 保留首次出现的条目（与旧 findIndex 语义一致），不改动入参数组。
 */
export function mergeRequestBatch(
  existing: RequestItem[],
  batch: RequestItem[],
  limit: number = MAX_CACHED_REQUESTS
): RequestItem[] {
  const seen = new Set<unknown>()
  const merged: RequestItem[] = []
  for (let index = batch.length - 1; index >= 0; index -= 1) {
    const item = batch[index]
    if (seen.has(item.id)) continue
    seen.add(item.id)
    merged.push(item)
  }
  for (const item of existing) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    merged.push(item)
  }
  return merged.slice(0, limit)
}

export interface ResponseUpdateQueue {
  /** 暂存响应更新（同 id 只保留最后一次），按批延迟应用 */
  push(requestId: string | number | undefined, response: any): void
  /** 丢弃尚未应用的暂存更新并取消定时器 */
  clear(): void
}

/**
 * 将高频响应事件合并到同一帧任务中应用，避免每个响应都触发一次整表重渲染。
 * 同一 id 在批内只保留最后一次响应。
 */
export function createResponseUpdateQueue(
  apply: (requestId: string, response: any) => void,
  delayMs: number = CAPTURE_BATCH_DELAY_MS
): ResponseUpdateQueue {
  const pending = new Map<string, any>()
  let handle: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    handle = null
    const updates = [...pending.entries()]
    pending.clear()
    for (const [id, response] of updates) apply(id, response)
  }

  return {
    push(requestId, response) {
      if (requestId === undefined || requestId === null) return
      pending.set(String(requestId), response)
      if (handle !== null) return
      handle = setTimeout(flush, delayMs)
    },
    clear() {
      if (handle !== null) {
        clearTimeout(handle)
        handle = null
      }
      pending.clear()
    }
  }
}
