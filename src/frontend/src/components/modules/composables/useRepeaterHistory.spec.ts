import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { useRepeaterHistory } from './useRepeaterHistory'

function setup(selected: RequestItem | null) {
  const replayHistory = ref<any[]>([])
  const selectedRepeaterRequest = ref<RequestItem | null>(selected)
  const { handleReplayCompleted } = useRepeaterHistory({
    replayHistory,
    selectedHistoryId: ref<string | number | null>(null),
    selectedRepeaterRequest,
    selectedRepeaterResponse: ref<any | null>(null),
    originalRequests: ref<RequestItem[]>([]),
    saveRepeaterData: vi.fn()
  })
  return { replayHistory, handleReplayCompleted }
}

describe('useRepeaterHistory - handleReplayCompleted 关联', () => {
  it('历史记录优先关联当前重放条目 id，而非后端 record 的数字 id', () => {
    const entry = { id: 'repeater-1700000000000-abc123', method: 'GET', url: 'http://example.com/' } as RequestItem
    const { replayHistory, handleReplayCompleted } = setup(entry)

    handleReplayCompleted({
      record: { id: 55, original_request_id: 9 },
      response: { statusCode: 200 },
      responseTime: 12,
      success: true
    })

    expect(replayHistory.value).toHaveLength(1)
    expect(replayHistory.value[0].originalRequestId).toBe('repeater-1700000000000-abc123')
    expect(replayHistory.value[0].backendId).toBe(55)
  })

  it('未选中条目时回退到后端 record 的 original_request_id', () => {
    const { replayHistory, handleReplayCompleted } = setup(null)

    handleReplayCompleted({
      record: { id: 56, original_request_id: 9 },
      response: { statusCode: 200 },
      responseTime: 5,
      success: true
    })

    expect(replayHistory.value[0].originalRequestId).toBe('9')
  })
})
