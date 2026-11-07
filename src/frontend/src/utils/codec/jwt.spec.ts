import { describe, it, expect } from 'vitest'
import { parseJwt, formatJwtText } from './jwt'
import { bytesToBase64Url } from './base'

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function makeToken(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }): string {
  return `${bytesToBase64Url(utf8(JSON.stringify(header)))}.${bytesToBase64Url(utf8(JSON.stringify(payload)))}.${bytesToBase64Url(utf8('signature-bytes'))}`
}

describe('parseJwt', () => {
  it('解析合法 token', () => {
    const info = parseJwt(makeToken({ sub: '123', exp: 2000000000 }))
    expect(info.header.alg).toBe('HS256')
    expect(info.payload.sub).toBe('123')
    expect(info.exp).toBe(2000000000)
    expect(info.expired).toBe(false)
    expect(info.signature.length).toBeGreaterThan(0)
  })

  it('检测已过期 exp', () => {
    const info = parseJwt(makeToken({ exp: 1000000000 }))
    expect(info.expired).toBe(true)
  })

  it('无 exp 时 expired 为 null', () => {
    const info = parseJwt(makeToken({ sub: '1' }))
    expect(info.exp).toBeNull()
    expect(info.expired).toBeNull()
  })

  it('段数不符抛错', () => {
    expect(() => parseJwt('abc.def')).toThrow('三段')
    expect(() => parseJwt('')).toThrow('三段')
  })

  it('段含非法字符抛错', () => {
    const header = bytesToBase64Url(utf8('{"alg":"none"}'))
    const payload = bytesToBase64Url(utf8('{"sub":"1"}'))
    expect(() => parseJwt(`${header}.${payload}.sig+`)).toThrow('非法字符')
  })

  it('非 JSON 段抛错', () => {
    const bad = `${bytesToBase64Url(utf8('not json'))}.${bytesToBase64Url(utf8('{}'))}.sig`
    expect(() => parseJwt(bad)).toThrow('JSON')
  })

  it('非 UTF-8 段抛错', () => {
    const bad = `${bytesToBase64Url(Uint8Array.from([0xff, 0xfe]))}.${bytesToBase64Url(utf8('{}'))}.sig`
    expect(() => parseJwt(bad)).toThrow('UTF-8')
  })

  it('容忍首尾空白', () => {
    const token = makeToken({ sub: '1' })
    expect(parseJwt(`  ${token}\n`).token).toBe(token)
  })

  it('formatJwtText 输出三段', () => {
    const text = formatJwtText(parseJwt(makeToken({ sub: '1' })))
    expect(text).toContain('Header:')
    expect(text).toContain('Payload:')
    expect(text).toContain('Signature:')
  })
})
