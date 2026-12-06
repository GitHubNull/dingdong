import { describe, expect, it } from 'vitest'

import {
  blankRequest,
  requestToTargetInput,
  resultDetailToMessages,
  splitUrl,
  targetDetailToBaselineResponse,
  targetDetailToRequest
} from '@/components/authz/authzMessage'
import type { AuthzResultDetail, AuthzTargetDetail } from '@/services/api/authzTypes'

const detail: AuthzTargetDetail = {
  id: 7,
  name: '',
  method: 'POST',
  url: 'https://example.com:8443/api/users?id=1',
  contentType: 'application/json',
  hasBaseline: true,
  baselineStatus: 200,
  api: '/api/users',
  createdAt: '2026-12-06 10:00:00',
  headers: '{"Host":"example.com:8443","Content-Type":"application/json"}',
  bodyBase64: 'eyJhIjoxfQ==',
  baselineHeaders: 'Content-Type: application/json',
  baselineBodyBase64: 'eyJvayI6dHJ1ZX0='
}

describe('splitUrl', () => {
  it('拆解协议/域名/路径/端口', () => {
    expect(splitUrl('https://example.com:8443/api/users?id=1')).toEqual({
      protocol: 'https',
      domain: 'example.com',
      path: '/api/users?id=1',
      port: 8443,
      isTLS: true
    })
    expect(splitUrl('http://a.com/x').port).toBe(80)
    expect(splitUrl('not a url').domain).toBe('')
  })
})

describe('targetDetailToRequest', () => {
  it('组装请求编辑器模型', () => {
    const item = targetDetailToRequest(detail)
    expect(item.method).toBe('POST')
    expect(item.url).toBe(detail.url)
    expect(item.host).toBe('example.com')
    expect(item.targetPort).toBe(8443)
    expect(item.isTLS).toBe(true)
    expect(item.headers?.['Content-Type']).toBe('application/json')
    expect(item.requestBodyBase64).toBe('eyJhIjoxfQ==')
  })
})

describe('targetDetailToBaselineResponse', () => {
  it('有基线时组装响应模型', () => {
    const response = targetDetailToBaselineResponse(detail)
    expect(response?.statusCode).toBe(200)
    expect(response?.responseBodyBase64).toBe('eyJvayI6dHJ1ZX0=')
  })

  it('无基线时返回 null', () => {
    expect(
      targetDetailToBaselineResponse({ ...detail, baselineStatus: null, baselineBodyBase64: null })
    ).toBeNull()
  })
})

describe('resultDetailToMessages', () => {
  const result: AuthzResultDetail = {
    id: 3,
    runId: 1,
    seq: 1,
    sessionId: 's1',
    sessionName: '低权',
    isAnonymous: false,
    isBaseline: false,
    payloadValue: null,
    statusCode: 403,
    responseLen: 5,
    durationMs: 12,
    judgment: 'escalated',
    similarity: null,
    matchedRule: null,
    note: '',
    color: null,
    error: null,
    method: 'GET',
    url: 'http://example.com/admin',
    requestHeaders: 'Host: example.com',
    requestBodyBase64: '',
    responseHeaders: 'Content-Type: text/plain',
    responseBodyBase64: 'Zm9yYmlk',
    bodyTruncated: false,
    createdAt: '2026-12-06 10:01:00'
  }

  it('还原请求与响应模型', () => {
    const { request, response } = resultDetailToMessages(result)
    expect(request.method).toBe('GET')
    expect(request.url).toBe('http://example.com/admin')
    expect(request.headers?.Host).toBe('example.com')
    expect(response?.statusCode).toBe(403)
    expect(response?.duration).toBe(12)
    expect(response?.responseBodyBase64).toBe('Zm9yYmlk')
  })

  it('无响应时 response 为 null', () => {
    const { response } = resultDetailToMessages({ ...result, responseHeaders: '', responseBodyBase64: '' })
    expect(response).toBeNull()
  })
})

describe('requestToTargetInput', () => {
  it('编辑后回写目标并透传基线', () => {
    const item = targetDetailToRequest(detail)
    item.headers = { ...item.headers, 'X-Test': '1' }
    const input = requestToTargetInput(item, detail)
    expect(input.id).toBe(7)
    expect(JSON.parse(input.headers ?? '{}')['X-Test']).toBe('1')
    expect(input.baselineStatus).toBe(200)
    expect(input.baselineBodyBase64).toBe('eyJvayI6dHJ1ZX0=')
  })
})

describe('blankRequest', () => {
  it('空白模板可编辑', () => {
    const item = blankRequest()
    expect(item.method).toBe('GET')
    expect(item.url).toBe('http://host/')
  })
})
