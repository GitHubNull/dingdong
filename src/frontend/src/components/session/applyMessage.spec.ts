import { describe, expect, it } from 'vitest'

import type { RequestItem } from '@/services/api'
import { bytesToBase64 } from '@/utils/encoding'
import { mergeAppliedRequest } from './applyMessage'

const binding = {
  encryptGraphId: 'g-enc',
  encryptGraphName: '加密图',
  decryptGraphId: 'g-dec',
  decryptGraphName: '解密图',
  sourceRequestId: 12
}

const message = {
  id: 'repeater-1',
  method: 'POST',
  host: 'a.test',
  url: 'http://a.test/api',
  path: '/api',
  headers: { 'Content-Type': 'text/plain', 'Content-Length': '5' },
  requestBody: 'plain',
  requestBodyBase64: bytesToBase64(new TextEncoder().encode('plain')),
  manualPipeline: binding
} as unknown as RequestItem

describe('mergeAppliedRequest 绑定保留', () => {
  it('会话替换保留 manualPipeline 并同步更新 requestBodyBase64', () => {
    const edited = new TextEncoder().encode('session-edited')
    const merged = mergeAppliedRequest(message, {
      headers: { 'Content-Type': 'text/plain', 'Content-Length': '5' },
      body_base64: bytesToBase64(edited)
    })
    expect(merged).not.toBeNull()
    expect(merged!.manualPipeline).toEqual(binding)
    expect(merged!.requestBody).toBe('session-edited')
    expect(merged!.requestBodyBase64).toBe(bytesToBase64(edited))
    expect(merged!.headers?.['Content-Length']).toBe(String(edited.length))
  })

  it('无绑定时不引入绑定字段', () => {
    const { manualPipeline: _drop, ...unbound } = message as any
    const merged = mergeAppliedRequest(unbound, {
      headers: { 'Content-Type': 'text/plain' },
      body_base64: bytesToBase64(new TextEncoder().encode('x'))
    })
    expect(merged).not.toBeNull()
    expect(merged!.manualPipeline).toBeUndefined()
  })
})
