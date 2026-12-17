import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { bytesToBase64 } from '@/utils/encoding'
import { useRepeaterSelection } from './useRepeaterSelection'

const baseRequest = (): RequestItem => ({
  id: '715',
  dataSequence: 1,
  method: 'GET',
  url: 'http://127.0.0.1:18080/api/products?src=fresh',
  host: '127.0.0.1',
  path: '/api/products',
  targetPort: 18080,
  isTLS: false,
  headers: {
    'x-fresh': '3',
    accept: '*/*',
    host: '127.0.0.1:18080',
    'user-agent': 'curl/8.5.0'
  },
  requestBody: '',
  statusCode: 200,
  dateTime: new Date('2026-11-14T00:00:00Z'),
  timestamp: new Date('2026-11-14T00:00:00Z'),
  responseLength: 0,
  contentType: 'application/json',
  hasParams: false,
  hasBodyParams: false,
  hasResponse: true,
  isModified: false,
  duration: 1
})

const createSelection = () => {
  const originalRequests = ref<RequestItem[]>([baseRequest()])
  const selectedOriginalId = ref<string | number | null>('715')
  const selectedHistoryId = ref<string | number | null>(null)
  const selectedRepeaterRequest = ref<RequestItem | null>(null)
  const selectedRepeaterResponse = ref<any | null>(null)
  const selectionVersion = ref(0)
  const saveRepeaterData = vi.fn()
  const { handleSelectHistory } = useRepeaterSelection({
    originalRequests,
    selectedOriginalId,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    selectionVersion,
    saveRepeaterData
  })
  return {
    originalRequests,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    selectionVersion,
    handleSelectHistory
  }
}

// 后端同步的重放历史只带 method/url/headers/body，缺少 path/host 等字段
const historyItem = () => ({
  id: 57,
  method: 'GET',
  url: 'http://127.0.0.1:18080/api/products?src=fresh',
  statusCode: 200,
  originalRequestId: '715',
  original_request_id: 715,
  request: {
    id: '715',
    method: 'GET',
    url: 'http://127.0.0.1:18080/api/products?src=fresh',
    headers: {
      'proxy-connection': 'Keep-Alive',
      'x-fresh': '3',
      accept: '*/*',
      'user-agent': 'curl/8.5.0'
    },
    body: ''
  },
  response: {
    statusCode: 200,
    headers: {},
    body: '{"ok": true}'
  }
})

describe('useRepeaterSelection.handleSelectHistory', () => {
  it('补齐后端历史缺失的 path/host 并保留完整请求行数据', () => {
    const selection = createSelection()
    selection.handleSelectHistory(historyItem())

    const request = selection.selectedRepeaterRequest.value
    expect(request).not.toBeNull()
    expect(request?.method).toBe('GET')
    expect(request?.path).toBe('/api/products')
    expect(request?.host).toBe('127.0.0.1')
    expect(request?.url).toBe('http://127.0.0.1:18080/api/products?src=fresh')
    expect(request?.requestBody).toBe('')
    expect(request?.headers).toMatchObject({ 'x-fresh': '3' })
  })

  it('通过 originalRequestId 关联原始请求并回填原始字段', () => {
    const selection = createSelection()
    selection.handleSelectHistory(historyItem())

    const request = selection.selectedRepeaterRequest.value
    expect(request?.id).toBe('715')
    expect(request?.targetPort).toBe(18080)
    expect(request?.isTLS).toBe(false)
  })

  it('选择历史后记录 selectedHistoryId 并设置重放响应', () => {
    const selection = createSelection()
    selection.handleSelectHistory(historyItem())

    expect(selection.selectedHistoryId.value).toBe(57)
    expect(selection.selectionVersion.value).toBe(1)
    expect(selection.selectedRepeaterResponse.value?.statusCode).toBe(200)
    expect(selection.selectedRepeaterResponse.value?.responseBody).toBe('{"ok": true}')
  })

  it('历史请求正文完整保留', () => {
    const selection = createSelection()
    const item = historyItem()
    item.request.body = 'a=1'
    selection.handleSelectHistory(item)

    expect(selection.selectedRepeaterRequest.value?.requestBody).toBe('a=1')
  })

  it('base64 响应体按 UTF-8 解码中文（不出现 Latin-1 乱码）', () => {
    const selection = createSelection()
    const item = historyItem()
    item.response.body = bytesToBase64(new TextEncoder().encode('{"title":"主件","ok":true}'))
    selection.handleSelectHistory(item)

    expect(selection.selectedRepeaterResponse.value?.responseBody).toBe('{"title":"主件","ok":true}')
  })

  it('按响应头 charset 解码 GBK base64 响应体', () => {
    const selection = createSelection()
    const item = historyItem()
    item.response.headers = { 'Content-Type': 'application/json; charset=gbk' } as never
    item.response.body = bytesToBase64(new Uint8Array([0xd6, 0xd0, 0xce, 0xc4])) // 中文（GBK）
    selection.handleSelectHistory(item)

    expect(selection.selectedRepeaterResponse.value?.responseBody).toBe('中文')
  })
})
