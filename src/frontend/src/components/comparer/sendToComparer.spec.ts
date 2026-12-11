import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getRequestDetail: vi.fn(),
  sendToComparer: vi.fn(),
  addItem: vi.fn(),
  openModule: vi.fn()
}))

vi.mock('@/services/api', () => ({
  apiService: { getRequestDetail: mocks.getRequestDetail }
}))

vi.mock('@/stores/comparer', () => ({
  comparerStore: {
    sendToComparer: mocks.sendToComparer,
    addItem: mocks.addItem
  }
}))

vi.mock('@/stores/navigation', () => ({
  navigationStore: { openModule: mocks.openModule }
}))

import { sendRequestToComparer, sendRequestsToComparer } from './sendToComparer'
import type { RequestItem } from '@/services/api'

function makeRequest(id: number, url: string): RequestItem {
  return { id, method: 'GET', url, host: 'a.test', headers: {}, requestBody: '' } as unknown as RequestItem
}

describe('sendToComparer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getRequestDetail.mockResolvedValue({ requestBody: 'body=1' })
  })

  it('单条：补全详情后还原请求报文并发送，label 取 url', async () => {
    await sendRequestToComparer(makeRequest(1, 'http://a.test/x'))
    expect(mocks.getRequestDetail).toHaveBeenCalledWith(1)
    const [text, opts] = mocks.sendToComparer.mock.calls[0] as [string, { label?: string }]
    expect(text).toContain('GET /x HTTP/1.1')
    expect(text).toContain('body=1')
    expect(opts.label).toBe('http://a.test/x')
    expect(mocks.openModule).not.toHaveBeenCalled()
  })

  it('单条：详情拉取失败退化为列表行元数据', async () => {
    mocks.getRequestDetail.mockRejectedValue(new Error('offline'))
    await sendRequestToComparer(makeRequest(2, 'http://b.test/'))
    expect(mocks.sendToComparer).toHaveBeenCalledTimes(1)
  })

  it('批量：逐条追加左侧、只在末尾切一次模块', async () => {
    await sendRequestsToComparer([makeRequest(1, 'http://a.test/1'), makeRequest(2, 'http://a.test/2')])
    expect(mocks.addItem).toHaveBeenCalledTimes(2)
    expect(mocks.addItem.mock.calls.every((call) => call[0] === 'left' && call[2] === 'send')).toBe(true)
    expect(mocks.openModule).toHaveBeenCalledTimes(1)
    expect(mocks.openModule).toHaveBeenCalledWith('comparer')
    expect(mocks.sendToComparer).not.toHaveBeenCalled()
  })

  it('批量：空数组不发送不切页', async () => {
    await sendRequestsToComparer([])
    expect(mocks.addItem).not.toHaveBeenCalled()
    expect(mocks.openModule).not.toHaveBeenCalled()
  })

  it('单条：支持发送响应报文到右侧', async () => {
    mocks.getRequestDetail.mockResolvedValue({
      statusCode: 200,
      responseHeaders: { 'Content-Type': 'application/json' },
      responseBody: '{"ok":true}'
    })
    await sendRequestToComparer(makeRequest(3, 'http://a.test/x'), { type: 'response', side: 'right' })
    const [text, opts] = mocks.sendToComparer.mock.calls[0] as [string, { side?: string; label?: string }]
    expect(text).toContain('HTTP/1.1 200 OK')
    expect(text).toContain('{"ok":true}')
    expect(opts.side).toBe('right')
  })

  it('批量：统一追加到右侧并构建响应报文', async () => {
    mocks.getRequestDetail.mockResolvedValue({
      statusCode: 204,
      responseBody: ''
    })
    await sendRequestsToComparer(
      [makeRequest(4, 'http://a.test/1'), makeRequest(5, 'http://a.test/2')],
      { type: 'response', side: 'right' }
    )
    expect(mocks.addItem).toHaveBeenCalledTimes(2)
    expect(mocks.addItem.mock.calls.every(call => call[0] === 'right')).toBe(true)
    expect(mocks.addItem.mock.calls[0][1]).toContain('HTTP/1.1 204')
  })
})
