import type { RequestItem } from '@/services/api'

export const MAX_CACHED_REQUESTS = 2000
export const CAPTURE_BATCH_DELAY_MS = 50

export interface RequestBatchBuffer {
  enqueue(request: RequestItem, flush: (batch: RequestItem[]) => void): void
}

/**
 * 将高频捕获事件合并为 50ms 一批，避免每个请求都触发一次完整列表重排。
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
 */
export function mergeRequestBatch(
  existing: RequestItem[],
  batch: RequestItem[],
  limit: number = MAX_CACHED_REQUESTS
): RequestItem[] {
  return [...batch.reverse(), ...existing]
    .filter((item, index, items) => items.findIndex(candidate => candidate.id === item.id) === index)
    .slice(0, limit)
}
