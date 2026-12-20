import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { useRepeaterSelection } from './useRepeaterSelection'
import { useRepeaterHistory } from './useRepeaterHistory'

const binding = {
  encryptGraphId: 'g-enc',
  encryptGraphName: '加密图',
  decryptGraphId: 'g-dec',
  decryptGraphName: '解密图',
  sourceRequestId: 12
}

const entry = (): RequestItem =>
  ({
    id: 'repeater-1',
    dataSequence: 1,
    method: 'POST',
    url: 'http://a.test/api',
    host: 'a.test',
    path: '/api',
    targetPort: 80,
    statusCode: 0,
    dateTime: new Date('2026-12-20T00:00:00Z'),
    timestamp: new Date('2026-12-20T00:00:00Z'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS: false,
    duration: 0,
    headers: { 'Content-Type': 'text/plain' },
    requestBody: 'plain',
    manualPipeline: binding
  }) as RequestItem

function setupSelection(original: RequestItem[] = []) {
  const originalRequests = ref<RequestItem[]>(original)
  const selectedOriginalId = ref<string | number | null>(null)
  const selectedHistoryId = ref<string | number | null>(null)
  const selectedRepeaterRequest = ref<RequestItem | null>(null)
  const selectedRepeaterResponse = ref<any | null>(null)
  const selectionVersion = ref(0)
  const saveRepeaterData = vi.fn()
  const selection = useRepeaterSelection({
    originalRequests,
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    selectionVersion,
    saveRepeaterData
  })
  return { selectedRepeaterRequest, saveRepeaterData, ...selection }
}

describe('重放历史与原始条目的绑定保留', () => {
  it('本地历史（request 副本带绑定）选择后保留绑定', () => {
    const { handleSelectHistory, selectedRepeaterRequest } = setupSelection()
    handleSelectHistory({
      id: 'h-1',
      originalRequestId: 'repeater-1',
      original_request_id: 'repeater-1',
      request: entry(),
      response: { statusCode: 200, headers: {}, body: 'ok' }
    })
    expect(selectedRepeaterRequest.value?.manualPipeline).toEqual(binding)
  })

  it('历史请求缺绑定但原条目仍在时从原条目带回绑定', () => {
    const original = entry()
    const { handleSelectHistory, selectedRepeaterRequest } = setupSelection([original])
    const { manualPipeline: _drop, ...minimal } = original as any
    handleSelectHistory({
      id: 'h-2',
      originalRequestId: 'repeater-1',
      original_request_id: 'repeater-1',
      request: { ...minimal, headers: {}, body: 'from-backend' }
    })
    expect(selectedRepeaterRequest.value?.manualPipeline).toEqual(binding)
  })

  it('后端同步的最小历史且原条目不存在时不静默补绑', () => {
    const { handleSelectHistory, selectedRepeaterRequest } = setupSelection()
    handleSelectHistory({
      id: 57,
      method: 'POST',
      url: 'http://a.test/api',
      statusCode: 200,
      originalRequestId: '999',
      original_request_id: 999,
      request: { id: '999', method: 'POST', url: 'http://a.test/api', headers: {}, body: 'x' },
      response: { statusCode: 200, headers: {}, body: 'ok' }
    })
    expect(selectedRepeaterRequest.value).not.toBeNull()
    expect(selectedRepeaterRequest.value?.manualPipeline).toBeUndefined()
  })

  it('重放完成写入的本地历史副本携带绑定', () => {
    const replayHistory = ref<any[]>([])
    const selected = ref<RequestItem | null>(entry())
    const { handleReplayCompleted } = useRepeaterHistory({
      replayHistory,
      selectedHistoryId: ref<string | number | null>(null),
      selectedRepeaterRequest: selected,
      selectedRepeaterResponse: ref<any | null>(null),
      originalRequests: ref<RequestItem[]>([entry()]),
      saveRepeaterData: vi.fn()
    })
    handleReplayCompleted({
      record: { id: 88, original_request_id: 12 },
      response: { statusCode: 200 },
      responseTime: 3,
      success: true
    })
    expect(replayHistory.value[0].request.manualPipeline).toEqual(binding)
    expect(replayHistory.value[0].originalRequest.manualPipeline).toEqual(binding)
    expect(replayHistory.value[0].original_request_id).toBe('repeater-1')
  })
})
