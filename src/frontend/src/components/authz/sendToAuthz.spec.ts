import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getRequestDetail: vi.fn(),
  saveTarget: vi.fn(),
  notifyModuleSent: vi.fn(),
  openModule: vi.fn()
}))

vi.mock('@/services/api', () => ({
  apiService: { getRequestDetail: mocks.getRequestDetail }
}))

vi.mock('@/stores/authz', () => ({
  authzStore: { saveTarget: mocks.saveTarget }
}))

vi.mock('@/stores/moduleFlash', () => ({
  moduleFlash: { notifyModuleSent: mocks.notifyModuleSent }
}))

vi.mock('@/stores/navigation', () => ({
  navigationStore: { openModule: mocks.openModule }
}))

import { sendRequestToAuthz, sendRequestsToAuthz } from './sendToAuthz'
import type { RequestItem } from '@/services/api'

/** 列表行形态：requestBody 恒为 ''、responseHeaders={}、无响应体 base64。 */
function makeListRow(overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: 42,
    method: 'GET',
    url: 'http://127.0.0.1:18099/json',
    host: '127.0.0.1',
    targetPort: 18099,
    headers: { Host: '127.0.0.1:18099' },
    responseHeaders: {},
    requestBody: '',
    responseBody: '',
    statusCode: 200,
    ...overrides
  } as unknown as RequestItem
}

describe('sendToAuthz', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.saveTarget.mockResolvedValue(1)
  })

  it('列表行发送：总是补拉详情，保存完整基线响应头与响应体', async () => {
    const listRow = makeListRow()
    mocks.getRequestDetail.mockResolvedValue({
      ...listRow,
      responseHeaders: { 'Content-Type': 'application/json', Connection: 'keep-alive' },
      responseBodyBase64: 'eyJpZCI6MX0='
    })

    await sendRequestToAuthz(listRow)

    expect(mocks.getRequestDetail).toHaveBeenCalledWith(42)
    expect(mocks.saveTarget).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      url: 'http://127.0.0.1:18099/json',
      baselineStatus: 200,
      baselineHeaders: 'Content-Type: application/json\nConnection: keep-alive',
      baselineBodyBase64: 'eyJpZCI6MX0='
    }))
  })

  it('详情拉取失败：退化为列表行元数据且不抛出', async () => {
    mocks.getRequestDetail.mockRejectedValue(new Error('offline'))

    await expect(sendRequestToAuthz(makeListRow())).resolves.toBe(1)

    expect(mocks.saveTarget).toHaveBeenCalledWith(expect.objectContaining({
      baselineStatus: 200,
      baselineHeaders: '',
      baselineBodyBase64: ''
    }))
  })

  it('无响应请求：基线三字段均为 null', async () => {
    const listRow = makeListRow({ statusCode: 0, hasResponse: false })
    mocks.getRequestDetail.mockResolvedValue({ ...listRow })

    await sendRequestToAuthz(listRow)

    expect(mocks.saveTarget).toHaveBeenCalledWith(expect.objectContaining({
      baselineStatus: null,
      baselineHeaders: null,
      baselineBodyBase64: null
    }))
  })

  it('单条入口：列表行请求体为空串时也从详情补全请求体', async () => {
    const listRow = makeListRow({ method: 'POST', requestBody: '' })
    mocks.getRequestDetail.mockResolvedValue({
      ...listRow,
      headers: { Host: '127.0.0.1:18099', 'Content-Type': 'application/x-www-form-urlencoded' },
      requestBodyBase64: 'YT0xJmI9Mg==',
      responseBodyBase64: 'eyJpZCI6MX0='
    })

    const count = await sendRequestsToAuthz([listRow])

    expect(count).toBe(1)
    expect(mocks.saveTarget).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      bodyBase64: 'YT0xJmI9Mg==',
      contentType: 'application/x-www-form-urlencoded',
      baselineBodyBase64: 'eyJpZCI6MX0='
    }))
    expect(mocks.notifyModuleSent).toHaveBeenCalledWith('authz')
    expect(mocks.openModule).toHaveBeenCalledWith('authz')
  })
})
