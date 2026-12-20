import { describe, expect, it } from 'vitest'

import {
  defaultGraph,
  type PipelineConfig,
  type PipelineManualRunResult,
  type RequestItem
} from '@/services/api'
import { base64ToBytes, bytesToBase64 } from '@/utils/encoding'
import { buildMessageBytes } from '@/components/repeater/composables/messageBytes'
import {
  buildBoundRepeaterRequest,
  directionMatches,
  eligibleManualGraphs,
  resultToSyntheticMessage
} from './manualPipelineUtils'

function graph(id: string, name: string, hook: any, direction: any, enabled = true) {
  return { ...defaultGraph(hook), id, name, hook, direction, enabled }
}

function config(graphs: any[], enabled = false): PipelineConfig {
  return { version: 2, enabled, graphs, scripts: [] }
}

const source: RequestItem = {
  id: 12,
  dataSequence: 1,
  method: 'POST',
  host: 'old.test',
  targetPort: 80,
  url: 'http://old.test/old?x=1',
  path: '/old?x=1',
  statusCode: 200,
  dateTime: new Date('2026-12-20T00:00:00Z'),
  responseLength: 3,
  contentType: 'text/plain',
  hasParams: true,
  hasBodyParams: false,
  hasResponse: true,
  isModified: false,
  isTLS: false,
  timestamp: new Date('2026-12-20T00:00:00Z'),
  duration: 5,
  headers: { 'Content-Type': 'text/plain', Host: 'old.test' },
  requestBody: 'cipher',
  requestBodyBase64: bytesToBase64(new TextEncoder().encode('cipher')),
  decodedRequestBodyBase64: 'ZGVjb2RlZA==',
  decodedResponseBodyBase64: 'ZGVjb2RlZA==',
  decodedBy: ['plugin-a'],
  bodyDecoded: true,
  editedByHex: true,
  responseHeaders: { 'Content-Type': 'text/plain' },
  responseBody: 'cipher-resp',
  responseBodyBase64: bytesToBase64(new TextEncoder().encode('cipher-resp'))
}

function runResult(overrides: Partial<PipelineManualRunResult> = {}): PipelineManualRunResult {
  const body = 'plain-text'
  return {
    requestId: 12,
    side: 'request',
    graphId: 'g-dec',
    graphName: '手动解密',
    ok: true,
    applied: true,
    error: null,
    direction: 'request',
    method: 'POST',
    url: 'https://new.test:8443/api/v2?y=2',
    statusCode: 0,
    headers: { 'content-type': 'application/json', 'X-Out': '1' },
    bodyBase64: bytesToBase64(new TextEncoder().encode(body)),
    durationMs: 7,
    outcomes: [],
    ...overrides
  }
}

describe('manualPipelineUtils', () => {
  it('eligibleManualGraphs：manual + enabled + 方向匹配 + 搜索；全局开关不影响', () => {
    const cfg = config(
      [
        graph('g-dec', '手动解密 AES', 'manual', 'request', true),
        graph('g-both', '双向图', 'manual', 'both', true),
        graph('g-resp', '响应解密', 'manual', 'response', true),
        graph('g-off', '停用手动', 'manual', 'request', false),
        graph('g-live', '自动图', 'preSend', 'request', true)
      ],
      false
    )
    expect(eligibleManualGraphs(cfg, 'request').map((g) => g.id)).toEqual(['g-dec', 'g-both'])
    expect(eligibleManualGraphs(cfg, 'response').map((g) => g.id)).toEqual(['g-both', 'g-resp'])
    expect(eligibleManualGraphs(cfg, 'request', 'AES').map((g) => g.id)).toEqual(['g-dec'])
    expect(eligibleManualGraphs(cfg, 'request', 'g-both').map((g) => g.id)).toEqual(['g-both'])
    expect(eligibleManualGraphs(null, 'request')).toEqual([])
    expect(directionMatches('both', 'response')).toBe(true)
    expect(directionMatches('request', 'response')).toBe(false)
  })

  it('resultToSyntheticMessage 请求侧：重算 URL/头/contentType，清解码标记，不改源对象', () => {
    const snapshot = JSON.stringify(source)
    const synthetic = resultToSyntheticMessage(source, runResult(), 'request')

    expect(JSON.stringify(source)).toBe(snapshot)
    expect(synthetic).not.toBe(source)
    expect(synthetic.method).toBe('POST')
    expect(synthetic.url).toBe('https://new.test:8443/api/v2?y=2')
    expect(synthetic.host).toBe('new.test')
    expect(synthetic.path).toBe('/api/v2?y=2')
    expect(synthetic.targetPort).toBe(8443)
    expect(synthetic.isTLS).toBe(true)
    expect(synthetic.hasParams).toBe(true)
    expect(synthetic.headers).toEqual({ 'content-type': 'application/json', 'X-Out': '1' })
    expect(synthetic.contentType).toBe('application/json')
    expect(synthetic.requestBody).toBe('plain-text')
    expect(synthetic.requestBodyBase64).toBe(bytesToBase64(new TextEncoder().encode('plain-text')))
    expect(synthetic.bodyDecoded).toBeUndefined()
    expect(synthetic.decodedBy).toBeUndefined()
    expect(synthetic.decodedRequestBodyBase64).toBeUndefined()
    expect(synthetic.decodedResponseBodyBase64).toBeUndefined()
    expect(synthetic.editedByHex).toBe(false)
    // 合成报文原始字节使用结果 body 字节
    const { bytes, bodyOffset } = buildMessageBytes(synthetic, 'request')
    expect(new TextDecoder().decode(bytes.subarray(bodyOffset))).toBe('plain-text')
  })

  it('resultToSyntheticMessage 响应侧：替换响应字段并重算 contentType，不清请求侧展示字段', () => {
    const snapshot = JSON.stringify(source)
    const bodyBase64 = bytesToBase64(new TextEncoder().encode('{"ok":true}'))
    const synthetic = resultToSyntheticMessage(
      source,
      runResult({
        side: 'response',
        statusCode: 201,
        headers: { 'Content-Type': 'application/json' },
        bodyBase64
      }),
      'response'
    )
    expect(JSON.stringify(source)).toBe(snapshot)
    expect(synthetic.statusCode).toBe(201)
    expect(synthetic.responseHeaders).toEqual({ 'Content-Type': 'application/json' })
    expect(synthetic.contentType).toBe('application/json')
    expect(synthetic.responseBody).toBe('{"ok":true}')
    expect(synthetic.responseBodyBase64).toBe(bodyBase64)
    expect(synthetic.requestBody).toBe('cipher')
    expect(synthetic.bodyDecoded).toBeUndefined()
    expect(synthetic.decodedBy).toBeUndefined()
    expect(synthetic.editedByHex).toBe(false)
  })

  it('二进制正文以 base64 文本展示且原始字节保真', () => {
    const binary = new Uint8Array([0, 1, 255, 2])
    const synthetic = resultToSyntheticMessage(
      source,
      runResult({ headers: { 'content-type': 'application/octet-stream' }, bodyBase64: bytesToBase64(binary) }),
      'request'
    )
    expect(synthetic.contentType).toBe('application/octet-stream')
    expect(synthetic.requestBody).toBe(bytesToBase64(binary))
    expect(synthetic.requestBodyBase64).toBe(bytesToBase64(binary))
    const { bytes, bodyOffset } = buildMessageBytes(synthetic, 'request')
    expect(Array.from(bytes.subarray(bodyOffset))).toEqual(Array.from(binary))
    expect(Array.from(base64ToBytes(synthetic.requestBodyBase64!)!)).toEqual(Array.from(binary))
  })

  it('buildBoundRepeaterRequest：加绑定、换新 id、清响应/解码字段，URL 非法时拒绝', () => {
    const bound = buildBoundRepeaterRequest(source, runResult(), {
      encryptGraphId: ' g-enc ',
      encryptGraphName: '手动加密',
      decryptGraphId: 'g-dec',
      decryptGraphName: '手动解密',
      sourceRequestId: 12
    })
    expect(String(bound.id)).toMatch(/^repeater-/)
    expect(String(bound.id)).not.toBe(String(source.id))
    expect(bound.sourceRequestId).toBe(12)
    expect(bound.manualPipeline).toEqual({
      encryptGraphId: 'g-enc',
      encryptGraphName: '手动加密',
      decryptGraphId: 'g-dec',
      decryptGraphName: '手动解密',
      sourceRequestId: 12
    })
    expect(bound.statusCode).toBe(0)
    expect(bound.hasResponse).toBe(false)
    expect(bound.responseHeaders).toBeUndefined()
    expect(bound.responseBody).toBe('')
    expect(bound.responseBodyBase64).toBeUndefined()
    expect(bound.responseLength).toBe(0)
    expect(bound.duration).toBe(0)
    expect(bound.bodyDecoded).toBeUndefined()
    expect(bound.decodedBy).toBeUndefined()
    expect(bound.decodedRequestBodyBase64).toBeUndefined()
    expect(bound.decodedResponseBodyBase64).toBeUndefined()
    expect(bound.editedByHex).toBe(false)
    expect(bound.method).toBe('POST')
    expect(bound.url).toBe('https://new.test:8443/api/v2?y=2')
    expect(bound.headers).toEqual({ 'content-type': 'application/json', 'X-Out': '1' })
    expect(bound.contentType).toBe('application/json')
    expect(bound.requestBody).toBe('plain-text')
    expect(bound.requestBodyBase64).toBe(bytesToBase64(new TextEncoder().encode('plain-text')))

    expect(() =>
      buildBoundRepeaterRequest(source, runResult({ url: 'not a url' }), {
        encryptGraphId: 'g-enc'
      })
    ).toThrow()
    expect(() =>
      buildBoundRepeaterRequest(source, runResult(), { encryptGraphId: '   ' })
    ).toThrow()
  })
})
