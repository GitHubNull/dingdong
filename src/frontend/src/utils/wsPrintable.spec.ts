import { describe, expect, it } from 'vitest'
import {
  decodeUtf8Strict,
  framePayloadBytes,
  framePayloadText,
  isPrintableFrame,
  isPrintableText
} from './wsPrintable'
import type { WebSocketMessage } from '@/services/api'

function frame(overrides: Partial<WebSocketMessage>): WebSocketMessage {
  return {
    id: 1,
    sessionId: 1,
    direction: 'incoming',
    type: 'binary',
    size: 0,
    timestamp: '2026-11-02T08:00:00Z',
    isIntercepted: false,
    isModified: false,
    isDropped: false,
    truncated: false,
    ...overrides
  }
}

describe('wsPrintable', () => {
  it('accepts CJK and whitespace as printable', () => {
    expect(isPrintableText('目标域测试\n第二行\tok')).toBe(true)
    expect(isPrintableText('')).toBe(true)
  })

  it('rejects control characters and replacement chars', () => {
    expect(isPrintableText('abc\u0000def')).toBe(false)
    expect(isPrintableText('abc\u0007')).toBe(false)
    expect(isPrintableText('bad\uFFFD')).toBe(false)
  })

  it('decodes strict utf-8 and rejects invalid sequences', () => {
    expect(decodeUtf8Strict(new TextEncoder().encode('你好'))).toBe('你好')
    expect(decodeUtf8Strict(new Uint8Array([0xff, 0xfe]))).toBeNull()
  })

  it('extracts payload bytes for text and binary frames', () => {
    const textBytes = framePayloadBytes(frame({ type: 'text', text: 'AB' }))
    expect(textBytes && Array.from(textBytes)).toEqual([65, 66])
    const binaryBytes = framePayloadBytes(frame({ dataBase64: 'AAEC' }))
    expect(binaryBytes && Array.from(binaryBytes)).toEqual([0, 1, 2])
    expect(framePayloadBytes(frame({}))).toBeNull()
  })

  it('classifies frames by printability', () => {
    expect(isPrintableFrame(frame({ type: 'text', text: '{"ok":true}' }))).toBe(true)
    expect(isPrintableFrame(frame({ dataBase64: 'AAH/' }))).toBe(false)
    expect(isPrintableFrame(frame({ dataBase64: Buffer.from('hello').toString('base64') }))).toBe(true)
    expect(isPrintableFrame(frame({}))).toBe(false)
    expect(framePayloadText(frame({ dataBase64: 'AAH/' }))).toBeNull()
  })
})
