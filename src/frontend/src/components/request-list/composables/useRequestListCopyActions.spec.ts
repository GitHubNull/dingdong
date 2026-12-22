// @vitest-environment happy-dom

import { computed } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RequestItem } from '@/services/api'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}))

const api = vi.hoisted(() => ({ getRequestDetail: vi.fn() }))
vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: api }))

const raw = vi.hoisted(() => ({
  copyHttpRawToClipboard: vi.fn(async (_request: RequestItem) => {}),
  downloadHttpRaw: vi.fn(async (_request: RequestItem) => '/tmp/raw.txt')
}))
vi.mock('@/utils/httpRawFormatter', () => raw)

import { useRequestListCopyActions } from './useRequestListCopyActions'

const writeText = vi.hoisted(() => vi.fn(async (_text: string) => {}))

function request(overrides: Partial<RequestItem>): RequestItem {
  return { id: '1', method: 'GET', url: '', headers: {}, ...overrides } as RequestItem
}

describe('useRequestListCopyActions', () => {
  beforeEach(() => {
    writeText.mockClear()
    api.getRequestDetail.mockReset()
    api.getRequestDetail.mockResolvedValue(null)
    raw.copyHttpRawToClipboard.mockClear()
    raw.downloadHttpRaw.mockClear()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
  })

  it('copyUrl keeps the scheme of an absolute request url', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    await copyUrl(request({ url: 'http://test.com/test.html' }))
    expect(writeText).toHaveBeenCalledWith('http://test.com/test.html')
    expect(api.getRequestDetail).not.toHaveBeenCalled()
  })

  it('copyUrl derives https from isTLS when only host and path are present', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    const item = request({ path: '/api?x=1', host: 'example.com', isTLS: true })
    await copyUrl(item)
    expect(writeText).toHaveBeenCalledWith('https://example.com/api?x=1')
  })

  it('copyUrl derives http for plaintext requests and keeps the Host header port', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    await copyUrl(request({ path: '/api', host: 'example.com', isTLS: false }))
    expect(writeText).toHaveBeenLastCalledWith('http://example.com/api')

    await copyUrl(request({ path: '/a', headers: { Host: 'example.com:8080' }, isTLS: true }))
    expect(writeText).toHaveBeenLastCalledWith('https://example.com:8080/a')
  })

  it('copyCurl enriches the list row with detail headers and body', async () => {
    api.getRequestDetail.mockResolvedValue(request({
      method: 'POST',
      url: 'https://browser.events.data.msn.cn/OneCollector/1.0?cors=true',
      headers: {
        Host: 'browser.events.data.msn.cn',
        'User-Agent': 'UA/1',
        'Content-Type': 'text/plain;charset=UTF-8',
        Cookie: 'a=1; b=2'
      },
      requestBody: '{"name":"evt"}',
      requestBodyBase64: 'eyJuYW1lIjoiZXZ0In0='
    }))
    const { copyCurl } = useRequestListCopyActions(computed(() => []))
    await copyCurl(request({
      id: '7',
      method: 'POST',
      url: 'https://browser.events.data.msn.cn/OneCollector/1.0?cors=true',
      headers: { Host: 'browser.events.data.msn.cn' },
      requestBody: ''
    }))
    expect(api.getRequestDetail).toHaveBeenCalledWith('7')
    expect(writeText).toHaveBeenCalledWith(
      "curl -X 'POST' 'https://browser.events.data.msn.cn/OneCollector/1.0?cors=true'" +
      " -H 'Host: browser.events.data.msn.cn'" +
      " -H 'User-Agent: UA/1'" +
      " -H 'Content-Type: text/plain;charset=UTF-8'" +
      " -H 'Cookie: a=1; b=2'" +
      ` --data-raw '{"name":"evt"}'`
    )
  })

  it('does not refetch detail when the request already carries body/response', async () => {
    const { copyCurl } = useRequestListCopyActions(computed(() => []))
    await copyCurl(request({
      id: '12',
      method: 'POST',
      url: 'https://api.test/x',
      headers: { 'Content-Type': 'application/json' },
      requestBody: '{"edited":true}',
      responseHeaders: { 'Content-Type': 'application/json' },
      responseBody: '{"ok":true}'
    }))
    expect(api.getRequestDetail).not.toHaveBeenCalled()
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`--data-raw '{"edited":true}'`))
  })

  it('copyCurl falls back to the list row when detail is unavailable', async () => {
    const { copyCurl } = useRequestListCopyActions(computed(() => []))
    await copyCurl(request({ method: 'POST', path: '/submit', host: 'test.com', isTLS: true }))
    expect(writeText).toHaveBeenCalledWith(
      "curl -X 'POST' 'https://test.com/submit' -H 'Host: test.com'"
    )
  })

  it('copyPython includes detail headers and safely quoted body for any method', async () => {
    const body = '{"text":"a\\"\\"\\"b\'"}'
    api.getRequestDetail.mockResolvedValue(request({
      method: 'DELETE',
      url: 'https://api.test/submit',
      headers: { 'Content-Type': 'application/json', Cookie: 's=1' },
      requestBody: body
    }))
    const { copyPython } = useRequestListCopyActions(computed(() => []))
    await copyPython(request({ id: '9', method: 'DELETE', url: 'https://api.test/submit' }))
    const code = writeText.mock.calls[0][0]
    expect(code).toContain('import requests')
    expect(code).toContain('headers = {')
    expect(code).toContain('response = requests.delete(')
    expect(code).toContain('    url="https://api.test/submit"')
    expect(code).toContain('    headers=headers')
    const dataLine = code.split('\n').find((line: string) => line.trim().startsWith('data='))!
    expect(JSON.parse(dataLine.trim().slice('data='.length))).toBe(body)
    expect(code).toContain('response = requests.delete(')
  })

  it('copyPython falls back to requests.request for unusual methods', async () => {
    const { copyPython } = useRequestListCopyActions(computed(() => []))
    await copyPython(request({ method: 'PURGE', url: 'https://api.test/cache' }))
    const code = writeText.mock.calls[0][0]
    expect(code).toContain('response = requests.request(')
    expect(code).toContain('    method="PURGE"')
  })

  it('copyJson uses detail request and response bodies', async () => {
    api.getRequestDetail.mockResolvedValue(request({
      method: 'POST',
      url: 'https://api.test/x',
      headers: { 'Content-Type': 'application/json' },
      requestBody: '{"a":1}',
      statusCode: 201,
      responseHeaders: { 'Content-Type': 'application/json' },
      responseBody: '{"ok":true}'
    }))
    const { copyJson } = useRequestListCopyActions(computed(() => []))
    await copyJson(request({ id: '5', method: 'POST', url: 'https://api.test/x' }))
    const parsed = JSON.parse(writeText.mock.calls[0][0])
    expect(parsed.url).toBe('https://api.test/x')
    expect(parsed.body).toBe('{"a":1}')
    expect(parsed.statusCode).toBe(201)
    expect(parsed.responseHeaders).toEqual({ 'Content-Type': 'application/json' })
    expect(parsed.responseBody).toBe('{"ok":true}')
  })

  it('copyRequest (fullRequest) serializes the enriched detail', async () => {
    api.getRequestDetail.mockResolvedValue(request({ requestBody: '{"a":1}' }))
    const { copyRequest } = useRequestListCopyActions(computed(() => []))
    await copyRequest(request({ id: '6', url: 'https://api.test/x' }))
    expect(api.getRequestDetail).toHaveBeenCalledWith('6')
    expect(JSON.parse(writeText.mock.calls[0][0]).requestBody).toBe('{"a":1}')
  })

  it('copyRawHttp and downloadRawHttp pass the enriched detail', async () => {
    api.getRequestDetail.mockResolvedValue(request({
      id: '8',
      headers: { Host: 'a.test' },
      requestBody: '{"a":1}',
      responseBody: 'ok'
    }))
    const { copyRawHttp, downloadRawHttp } = useRequestListCopyActions(computed(() => []))
    await copyRawHttp(request({ id: '8', url: 'https://a.test/x' }))
    expect(raw.copyHttpRawToClipboard).toHaveBeenCalledWith(
      expect.objectContaining({ requestBody: '{"a":1}', responseBody: 'ok' }),
      true
    )
    await downloadRawHttp(request({ id: '8', url: 'https://a.test/x' }))
    expect(raw.downloadHttpRaw).toHaveBeenCalledWith(
      expect.objectContaining({ requestBody: '{"a":1}', responseBody: 'ok' }),
      true
    )
  })
})
