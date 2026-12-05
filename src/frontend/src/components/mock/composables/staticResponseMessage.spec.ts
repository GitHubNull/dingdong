import { describe, expect, it } from 'vitest'
import type { MockRule } from '@/services/api'
import { bytesToBase64 } from '@/utils/encoding'
import { buildMessageBytes } from '@/components/repeater/composables/messageBytes'
import {
  applyStaticResponseBytes,
  staticResponseMessage
} from './staticResponseMessage'

function staticRule(overrides: Partial<MockRule> = {}): MockRule {
  return {
    id: 'r1',
    name: 'demo',
    enabled: true,
    priority: 0,
    method: '',
    matchType: 'equals',
    pattern: '',
    response: {
      type: 'static',
      status: 201,
      headers: { 'Content-Type': 'application/json', 'X-Mock': '1' },
      bodyBase64: bytesToBase64(new TextEncoder().encode('{"ok":true}')),
      delayMs: 0
    },
    ...overrides
  }
}

function responseBytes(...lines: string[]): Uint8Array {
  return new TextEncoder().encode(lines.join('\r\n'))
}

describe('staticResponseMessage', () => {
  it('projects a static response into a pseudo RequestItem', () => {
    const message = staticResponseMessage(staticRule())
    expect(message.statusCode).toBe(201)
    expect(message.hasResponse).toBe(true)
    expect(message.contentType).toBe('application/json')
    expect(message.responseHeaders).toEqual({
      'Content-Type': 'application/json',
      'X-Mock': '1'
    })
    expect(new TextDecoder().decode(
      Uint8Array.from(atob(message.responseBodyBase64 ?? ''), (char) => char.charCodeAt(0))
    )).toBe('{"ok":true}')
    expect(message.responseBody).toBe('{"ok":true}')
  })

  it('falls back to defaults for a non-static rule', () => {
    const message = staticResponseMessage(staticRule({
      response: { type: 'script', source: 'func handle', delayMs: 0 }
    }))
    expect(message.statusCode).toBe(200)
    expect(message.contentType).toBe('')
    expect(message.responseBodyBase64).toBe('')
  })
})

describe('applyStaticResponseBytes', () => {
  it('round-trips a static response without changes', () => {
    const rule = staticRule()
    if (rule.response.type !== 'static') throw new Error('unreachable')
    const { bytes } = buildMessageBytes(staticResponseMessage(rule), 'response')
    const next = applyStaticResponseBytes(rule, bytes)
    expect(next).not.toBeNull()
    if (!next || next.response.type !== 'static') throw new Error('unreachable')
    expect(next.response.status).toBe(201)
    expect(next.response.headers).toEqual(rule.response.headers)
    expect(next.response.bodyBase64).toBe(rule.response.bodyBase64)
    expect(next.response.delayMs).toBe(0)
  })

  it('writes edited status, headers and body back into the rule', () => {
    const next = applyStaticResponseBytes(staticRule(), responseBytes(
      'HTTP/1.1 404 Not Found',
      'Content-Type: text/plain',
      'X-Edited: yes',
      '',
      'missing'
    ))
    if (!next || next.response.type !== 'static') throw new Error('unreachable')
    expect(next.response.status).toBe(404)
    expect(next.response.headers).toEqual({
      'Content-Type': 'text/plain',
      'X-Edited': 'yes'
    })
    expect(next.response.bodyBase64).toBe(bytesToBase64(new TextEncoder().encode('missing')))
    expect(next.name).toBe('demo')
  })

  it('rejects malformed messages and non-static rules', () => {
    expect(applyStaticResponseBytes(staticRule(), new TextEncoder().encode('no separator'))).toBeNull()
    expect(applyStaticResponseBytes(
      staticRule(),
      responseBytes('NOT HTTP', 'Content-Type: text/plain', '', 'x')
    )).toBeNull()
    expect(applyStaticResponseBytes(
      staticRule({ response: { type: 'forward', host: 'a', port: 1, useSsl: false } }),
      responseBytes('HTTP/1.1 200 OK', '', '')
    )).toBeNull()
  })
})
