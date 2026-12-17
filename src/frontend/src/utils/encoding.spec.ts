import { describe, expect, it } from 'vitest'
import {
  base64DecodeUTF8,
  bytesToBase64,
  decodeBytesWithCharset,
  decodeResponseBody,
  extractCharset,
  isValidUtf8Bytes,
  withUtf8Charset
} from './encoding'

const GBK_TEXT = new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2, 0xca, 0xd4]) // 中文测试（GBK）
const UTF8_TEXT = new TextEncoder().encode('中文测试')

describe('extractCharset', () => {
  it('extracts normalized charset labels', () => {
    expect(extractCharset('text/html; charset=GBK')).toBe('gb18030')
    expect(extractCharset('text/html; charset=gb2312')).toBe('gb18030')
    expect(extractCharset('application/json; charset="UTF-8"')).toBe('utf-8')
    expect(extractCharset('text/plain; charset=big5')).toBe('big5')
  })

  it('returns null when charset is missing', () => {
    expect(extractCharset('text/html')).toBeNull()
    expect(extractCharset('')).toBeNull()
  })
})

describe('decodeBytesWithCharset', () => {
  it('honors the declared charset', () => {
    expect(decodeBytesWithCharset(GBK_TEXT, 'text/html; charset=gbk')).toBe('中文测试')
    expect(decodeBytesWithCharset(UTF8_TEXT, 'text/plain; charset=utf-8')).toBe('中文测试')
  })

  it('falls back to UTF-8 then GB18030 when charset is undeclared', () => {
    expect(decodeBytesWithCharset(UTF8_TEXT, 'text/html')).toBe('中文测试')
    expect(decodeBytesWithCharset(GBK_TEXT, 'text/html')).toBe('中文测试')
    expect(decodeBytesWithCharset(GBK_TEXT, '')).toBe('中文测试')
  })

  it('base64DecodeUTF8 honors charset from contentType', () => {
    expect(base64DecodeUTF8(bytesToBase64(GBK_TEXT), 'text/html; charset=gbk')).toBe('中文测试')
  })
})

describe('decodeResponseBody', () => {
  it('decodes GBK response text instead of producing replacement garbage', () => {
    const encoded = bytesToBase64(GBK_TEXT)
    expect(decodeResponseBody(encoded, 'text/html; charset=gbk')).toBe('中文测试')
  })

  it('keeps long pure-Chinese text as text (not misdetected as binary)', () => {
    const text = '中文测试内容'.repeat(30)
    const bytes = new TextEncoder().encode(text)
    expect(decodeResponseBody(bytesToBase64(bytes), 'application/json; charset=utf-8')).toBe(text)
  })

  it('keeps binary content types as raw base64', () => {
    const encoded = bytesToBase64(GBK_TEXT)
    expect(decodeResponseBody(encoded, 'image/png')).toBe(encoded)
  })

  it('keeps undecodable binary garbage as raw base64', () => {
    const garbage = new Uint8Array(200).fill(0xff)
    const encoded = bytesToBase64(garbage)
    expect(decodeResponseBody(encoded, 'text/plain')).toBe(encoded)
  })
})

describe('charset rewrite helpers', () => {
  it('replaces or appends charset=utf-8', () => {
    expect(withUtf8Charset('text/html; charset=gbk')).toBe('text/html; charset=utf-8')
    expect(withUtf8Charset('application/json')).toBe('application/json; charset=utf-8')
  })

  it('validates strict UTF-8 byte streams', () => {
    expect(isValidUtf8Bytes(UTF8_TEXT)).toBe(true)
    expect(isValidUtf8Bytes(GBK_TEXT)).toBe(false)
  })
})
