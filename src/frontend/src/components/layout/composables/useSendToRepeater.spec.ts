import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RequestItem } from '@/services/api'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { repeaterEntry } from '@/stores/repeaterEntry'
import { appendPreparedRepeaterRequests, resetRepeaterInboxForTests } from '@/stores/repeaterInbox'
import { useSendToRepeater } from './useSendToRepeater'

const mocks = vi.hoisted(() => ({
  getRequestDetail: vi.fn()
}))

vi.mock('@/services/api', () => ({ apiService: mocks }))

function makeRequest(id: number | string): RequestItem {
  return {
    id,
    method: 'POST',
    host: 'example.com',
    url: 'https://example.com/api',
    path: '/api'
  } as RequestItem
}

describe('useSendToRepeater', () => {
  beforeEach(() => {
    resetRepeaterInboxForTests()
    mocks.getRequestDetail.mockReset()
    mocks.getRequestDetail.mockImplementation(async (id: number | string) => ({
      ...makeRequest(id),
      requestBody: `body-of-${id}`
    }))
    navigationStore.currentMenu.value = 'proxy'
    repeaterEntry.setAutoJumpAfterSend(false)
    repeaterEntry.pendingFocusId.value = null
  })

  it('同一请求连发两次生成两个不同 id 的条目，sourceRequestId 指向原请求', async () => {
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()
    const request = makeRequest(7)

    await handleSendToRepeater([request])
    await handleSendToRepeater([request])

    expect(repeaterRequests.value).toHaveLength(2)
    const [first, second] = repeaterRequests.value
    expect(first.id).not.toBe(second.id)
    expect(String(first.id)).toMatch(/^repeater-/)
    expect(first.sourceRequestId).toBe(7)
    expect(second.sourceRequestId).toBe(7)
  })

  it('以原始后端 id 拉取详情并合入正文', async () => {
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()
    await handleSendToRepeater([makeRequest(42)])

    expect(mocks.getRequestDetail).toHaveBeenCalledWith(42)
    expect(repeaterRequests.value[0].requestBody).toBe('body-of-42')
  })

  it('详情拉取失败时仍按送入数据追加条目', async () => {
    mocks.getRequestDetail.mockRejectedValue(new Error('not found'))
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()

    await handleSendToRepeater([makeRequest('session-1-abc')])

    expect(repeaterRequests.value).toHaveLength(1)
    expect(repeaterRequests.value[0].sourceRequestId).toBe('session-1-abc')
    expect(String(repeaterRequests.value[0].id)).toMatch(/^repeater-/)
  })

  it('已有 sourceRequestId 的条目再次发送时保留最初来源', async () => {
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()
    await handleSendToRepeater([makeRequest(9)])
    const sent = repeaterRequests.value[0]

    await handleSendToRepeater([sent])

    expect(repeaterRequests.value[1].sourceRequestId).toBe(9)
  })

  it('每次发送都递增闪烁节拍并指向重放模块', async () => {
    const { handleSendToRepeater } = useSendToRepeater()
    const before = moduleFlash.flashTick.value

    await handleSendToRepeater([makeRequest(1)])
    await handleSendToRepeater([makeRequest(1)])

    expect(moduleFlash.flashTick.value).toBe(before + 2)
    expect(moduleFlash.lastModule.value).toBe('repeater')
  })

  it('自动跳转关闭时不登记定位、不切换模块', async () => {
    const { handleSendToRepeater } = useSendToRepeater()

    await handleSendToRepeater([makeRequest(1)])

    expect(repeaterEntry.pendingFocusId.value).toBeNull()
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('自动跳转开启时登记最后一条新条目并切换到重放模块', async () => {
    repeaterEntry.setAutoJumpAfterSend(true)
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()

    await handleSendToRepeater([makeRequest(1), makeRequest(2)])

    const last = repeaterRequests.value[repeaterRequests.value.length - 1]
    expect(repeaterEntry.pendingFocusId.value).toBe(String(last.id))
    expect(navigationStore.currentMenu.value).toBe('repeater')
  })

  it('空数组直接返回，不产生任何副作用', async () => {
    const { repeaterRequests, handleSendToRepeater } = useSendToRepeater()
    const before = moduleFlash.flashTick.value

    await handleSendToRepeater([])

    expect(repeaterRequests.value).toHaveLength(0)
    expect(moduleFlash.flashTick.value).toBe(before)
    expect(mocks.getRequestDetail).not.toHaveBeenCalled()
  })

  it('prepared 追加不拉详情、原样保留合成字段与绑定，并触发通知/定位', async () => {
    repeaterEntry.setAutoJumpAfterSend(true)
    const { repeaterRequests } = useSendToRepeater()
    const prepared = {
      ...makeRequest('repeater-bound-1'),
      requestBody: '明文',
      requestBodyBase64: 'bWluZw==',
      manualPipeline: { encryptGraphId: 'g-enc', encryptGraphName: '加密图' }
    } as RequestItem
    const before = moduleFlash.flashTick.value

    const focusId = appendPreparedRepeaterRequests([prepared])

    expect(mocks.getRequestDetail).not.toHaveBeenCalled()
    expect(focusId).toBe('repeater-bound-1')
    expect(repeaterRequests.value).toHaveLength(1)
    expect(repeaterRequests.value[0]).toStrictEqual(prepared)
    expect(repeaterRequests.value[0].manualPipeline?.encryptGraphId).toBe('g-enc')
    expect(moduleFlash.flashTick.value).toBe(before + 1)
    expect(moduleFlash.lastModule.value).toBe('repeater')
    expect(repeaterEntry.pendingFocusId.value).toBe('repeater-bound-1')
    expect(navigationStore.currentMenu.value).toBe('repeater')
  })

  it('prepared 空数组不产生副作用', () => {
    const before = moduleFlash.flashTick.value
    expect(appendPreparedRepeaterRequests([])).toBeNull()
    expect(moduleFlash.flashTick.value).toBe(before)
  })
})
