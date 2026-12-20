import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { useRepeaterActions } from './useRepeaterActions'

function makeEntry(id = 'repeater-1'): RequestItem {
  return {
    id,
    dataSequence: 1,
    method: 'POST',
    host: 'a.test',
    targetPort: 80,
    url: 'http://a.test/api',
    path: '/api',
    statusCode: 0,
    dateTime: new Date('2026-12-20T00:00:00Z'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS: false,
    timestamp: new Date('2026-12-20T00:00:00Z'),
    duration: 0,
    headers: { 'Content-Type': 'text/plain' },
    requestBody: 'plain',
    requestBodyBase64: 'cGxhaW4=',
    manualPipeline: {
      encryptGraphId: 'g-enc',
      encryptGraphName: '加密图',
      decryptGraphId: 'g-dec',
      decryptGraphName: '解密图',
      sourceRequestId: 12
    }
  }
}

function setup() {
  const entry = makeEntry()
  const selectedOriginalId = ref<string | number | null>(entry.id)
  const selectedHistoryId = ref<string | number | null>('h-1')
  const selectedRepeaterRequest = ref<RequestItem | null>(entry)
  const originalRequests = ref<RequestItem[]>([entry])
  const replayHistory = ref<any[]>([
    {
      id: 'h-1',
      request: { ...entry },
      originalRequest: { ...entry }
    }
  ])
  const saveRepeaterData = vi.fn()
  const handleDeleteOriginalRequests = vi.fn()
  const { handleUpdateRequest } = useRepeaterActions({
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    originalRequests,
    replayHistory,
    saveRepeaterData,
    handleDeleteOriginalRequests
  })
  return {
    entry,
    selectedRepeaterRequest,
    originalRequests,
    replayHistory,
    saveRepeaterData,
    handleUpdateRequest
  }
}

describe('useRepeaterActions 绑定保留', () => {
  it('入参缺少 manualPipeline 字段时从旧条目合并保留绑定', () => {
    const ctx = setup()
    const { manualPipeline: _drop, ...withoutBinding } = ctx.entry
    ctx.handleUpdateRequest({ ...withoutBinding, requestBody: 'edited' })

    expect(ctx.selectedRepeaterRequest.value?.requestBody).toBe('edited')
    expect(ctx.selectedRepeaterRequest.value?.manualPipeline).toEqual(ctx.entry.manualPipeline)
    expect(ctx.originalRequests.value[0].manualPipeline).toEqual(ctx.entry.manualPipeline)
    expect(ctx.originalRequests.value[0].requestBody).toBe('edited')
    expect(ctx.replayHistory.value[0].request.manualPipeline).toEqual(ctx.entry.manualPipeline)
    expect(ctx.replayHistory.value[0].originalRequest.manualPipeline).toEqual(
      ctx.entry.manualPipeline
    )
    expect(ctx.saveRepeaterData).toHaveBeenCalled()
  })

  it('显式携带 manualPipeline 字段（即使为 undefined）视为主动解除绑定', () => {
    const ctx = setup()
    ctx.handleUpdateRequest({ ...ctx.entry, manualPipeline: undefined })

    expect(ctx.selectedRepeaterRequest.value?.manualPipeline).toBeUndefined()
    expect(ctx.originalRequests.value[0].manualPipeline).toBeUndefined()
    expect(ctx.replayHistory.value[0].request.manualPipeline).toBeUndefined()
    expect(ctx.replayHistory.value[0].originalRequest.manualPipeline).toBeUndefined()
    expect(ctx.saveRepeaterData).toHaveBeenCalled()
  })

  it('更换加密图的更新使用新绑定', () => {
    const ctx = setup()
    ctx.handleUpdateRequest({
      ...ctx.entry,
      manualPipeline: { ...ctx.entry.manualPipeline!, encryptGraphId: 'g-new', encryptGraphName: '新图' }
    })
    expect(ctx.selectedRepeaterRequest.value?.manualPipeline?.encryptGraphId).toBe('g-new')
    expect(ctx.originalRequests.value[0].manualPipeline?.encryptGraphName).toBe('新图')
    expect(ctx.replayHistory.value[0].request.manualPipeline?.encryptGraphId).toBe('g-new')
  })
})
