import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RequestItem } from '@/services/api'
import {
  CAPTURE_BATCH_DELAY_MS,
  createRequestBatchBuffer,
  createResponseUpdateQueue,
  mergeRequestBatch
} from './requestBatch'

function item(id: string, overrides: Partial<RequestItem> = {}): RequestItem {
  return { id, url: `https://example.com/${id}`, ...overrides } as RequestItem
}

describe('mergeRequestBatch', () => {
  it('prepends batch in reverse order and dedupes keeping the first occurrence', () => {
    const existing = [item('3'), item('2'), item('1')]
    const batch = [item('4'), item('2', { url: 'updated' })]

    const merged = mergeRequestBatch(existing, batch)

    expect(merged.map((entry) => entry.id)).toEqual(['2', '4', '3', '1'])
    expect(merged.find((entry) => entry.id === '2')?.url).toBe('updated')
  })

  it('truncates to limit and does not mutate inputs', () => {
    const existing = [item('3'), item('2')]
    const batch = [item('4'), item('5')]

    const merged = mergeRequestBatch(existing, batch, 3)

    expect(merged.map((entry) => entry.id)).toEqual(['5', '4', '3'])
    expect(batch.map((entry) => entry.id)).toEqual(['4', '5'])
    expect(existing.map((entry) => entry.id)).toEqual(['3', '2'])
  })
})

describe('createRequestBatchBuffer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('coalesces events within the delay and dedupes by id', () => {
    const flush = vi.fn()
    const buffer = createRequestBatchBuffer()

    buffer.enqueue(item('1'), flush)
    buffer.enqueue(item('2'), flush)
    buffer.enqueue(item('1'), flush)
    expect(flush).not.toHaveBeenCalled()

    vi.advanceTimersByTime(CAPTURE_BATCH_DELAY_MS)
    expect(flush).toHaveBeenCalledTimes(1)
    expect(flush.mock.calls[0][0].map((entry: RequestItem) => entry.id)).toEqual(['1', '2'])
  })
})

describe('createResponseUpdateQueue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps the latest response per id and flushes once after the delay', () => {
    const apply = vi.fn()
    const queue = createResponseUpdateQueue(apply)

    queue.push('1', { request_id: '1', status_code: 100 })
    queue.push('2', { request_id: '2', status_code: 200 })
    queue.push('1', { request_id: '1', status_code: 201 })
    expect(apply).not.toHaveBeenCalled()

    vi.advanceTimersByTime(CAPTURE_BATCH_DELAY_MS)
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenCalledWith('1', { request_id: '1', status_code: 201 })
    expect(apply).toHaveBeenCalledWith('2', { request_id: '2', status_code: 200 })
  })

  it('drops queued updates when cleared', () => {
    const apply = vi.fn()
    const queue = createResponseUpdateQueue(apply)

    queue.push('1', { request_id: '1' })
    queue.clear()
    vi.advanceTimersByTime(CAPTURE_BATCH_DELAY_MS)
    expect(apply).not.toHaveBeenCalled()
  })
})
