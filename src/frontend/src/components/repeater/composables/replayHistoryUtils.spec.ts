import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { useRepeaterHistory } from '@/components/modules/composables/useRepeaterHistory'
import {
  getReplayOriginalRequestId,
  normalizeReplayHistoryItem,
  scopeReplayHistory
} from './replayHistoryUtils'

const originalRequest = {
  id: 12,
  method: 'GET',
  host: '127.0.0.1',
  path: '/noresponse',
  url: 'http://127.0.0.1/noresponse'
} as RequestItem

function createHistoryState() {
  const replayHistory = ref<any[]>([])
  const selectedHistoryId = ref<string | number | null>(null)
  const selectedRepeaterRequest = ref<RequestItem | null>(originalRequest)
  const selectedRepeaterResponse = ref<any | null>(null)
  const saveRepeaterData = vi.fn()
  const state = useRepeaterHistory({
    replayHistory,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    originalRequests: ref([originalRequest]),
    saveRepeaterData
  })
  return { replayHistory, selectedRepeaterRequest, saveRepeaterData, ...state }
}

describe('replay history association', () => {
  it('normalizes supported original request id fields', () => {
    expect(getReplayOriginalRequestId({ original_request_id: 12 })).toBe('12')
    expect(getReplayOriginalRequestId({ originalRequestId: '13' })).toBe('13')
    expect(getReplayOriginalRequestId({ originalId: 14 })).toBe('14')
    expect(getReplayOriginalRequestId({ request: { id: 15 } })).toBe('15')
    expect(getReplayOriginalRequestId({ originalRequest: { id: 16 } })).toBe('16')
    expect(getReplayOriginalRequestId({})).toBeNull()
  })

  it('scopes empty, single, multiple and complete selections', () => {
    const history = [
      { id: 'a', original_request_id: 12 },
      { id: 'b', originalRequestId: '13' },
      { id: 'c', request: { id: 14 } },
      { id: 'legacy' }
    ]

    expect(scopeReplayHistory(history, [])).toEqual([])
    expect(scopeReplayHistory(history, ['12']).map(item => item.id)).toEqual(['a'])
    expect(scopeReplayHistory(history, ['12', '13']).map(item => item.id)).toEqual(['a', 'b'])
    expect(scopeReplayHistory(history, ['12', '13', '14']).map(item => item.id)).toEqual(['a', 'b', 'c'])
  })

  it('scopes a sole-target selection to that target only (regression: no select-all fallback)', () => {
    const history = [
      { id: 'a', original_request_id: 12 },
      { id: 'other', original_request_id: 13 },
      { id: 'orphan' }
    ]

    expect(scopeReplayHistory(history, ['12']).map(item => item.id)).toEqual(['a'])
  })

  it('adds the backend association to newly completed history', () => {
    const state = createHistoryState()
    state.handleReplayCompleted({
      record: { id: 99, seq: 4, original_request_id: 12 },
      response: { statusCode: 201 },
      responseTime: 25
    })

    expect(state.replayHistory.value[0]).toMatchObject({
      id: '99',
      seq: 4,
      original_request_id: 12,
      originalRequestId: '12',
      statusCode: 201
    })
    expect(getReplayOriginalRequestId(state.replayHistory.value[0])).toBe('12')
  })

  it('records replay response size, success and error message for new history rows', () => {
    const state = createHistoryState()
    state.handleReplayCompleted({
      record: { id: 100, seq: 5, original_request_id: 12, response_size: 321 },
      success: false,
      error: 'timeout',
      response: { statusCode: 504 }
    })
    expect(state.replayHistory.value[0]).toMatchObject({
      statusCode: 504,
      success: false,
      responseSize: 321,
      errorMessage: 'timeout'
    })

    state.handleReplayCompleted({
      record: { id: 101, seq: 6, original_request_id: 12, error_message: 'upstream refused' },
      response: { statusCode: 200 }
    })
    expect(state.replayHistory.value[0]).toMatchObject({
      statusCode: 200,
      success: true,
      errorMessage: 'upstream refused'
    })
  })

  it('deletes only the requested history record', async () => {
    const state = createHistoryState()
    state.replayHistory.value = [{ id: 'a' }, { id: 'b' }]
    await state.handleDeleteHistory({ id: 'a' })

    expect(state.replayHistory.value).toEqual([{ id: 'b' }])
    expect(state.saveRepeaterData).toHaveBeenCalled()
  })
})

describe('replay history normalization', () => {
  it('derives filtering fields from absolute URLs and responses', () => {
    const item = normalizeReplayHistoryItem({
      id: 'a',
      method: 'POST',
      url: 'https://api.example.com/users?page=1',
      response: { statusCode: 201 },
      responseTime: 42,
      executed_at: '2026-01-01T00:00:00Z'
    })

    expect(item).toMatchObject({
      host: 'api.example.com',
      path: '/users?page=1',
      statusCode: 201,
      duration: 42,
      replayTime: '2026-01-01T00:00:00Z'
    })
  })

  it('uses persistent seq as index regardless of display position', () => {
    const newest = normalizeReplayHistoryItem({ id: 'c', seq: 3 }, 0)
    const oldest = normalizeReplayHistoryItem({ id: 'a', seq: 1 }, 2)
    expect(newest.index).toBe(3)
    expect(oldest.index).toBe(1)
  })

  it('keeps seq stable with gaps after middle record deletion', () => {
    const remaining = [
      { id: 'c', seq: 3 },
      { id: 'a', seq: 1 }
    ]
    expect(remaining.map((item, index) => normalizeReplayHistoryItem(item, index).index)).toEqual([3, 1])
  })

  it('falls back to display position for legacy records without seq', () => {
    expect(normalizeReplayHistoryItem({ id: 'legacy' }, 1).index).toBe(2)
  })

  it('normalizes success, response size and error messages for history columns', () => {
    expect(normalizeReplayHistoryItem({
      id: 'ok',
      statusCode: 302,
      response_size: 128,
      error_message: ''
    })).toMatchObject({ success: true, responseSize: 128, errorMessage: '' })

    expect(normalizeReplayHistoryItem({
      id: 'err',
      statusCode: 500,
      responseSize: 64,
      error: { code: 'timeout' }
    })).toMatchObject({
      success: false,
      responseSize: 64,
      errorMessage: '{"code":"timeout"}'
    })

    expect(normalizeReplayHistoryItem({
      id: 'explicit',
      statusCode: 500,
      success: true,
      errorMessage: 'kept'
    })).toMatchObject({ success: true, errorMessage: 'kept' })
  })
})
