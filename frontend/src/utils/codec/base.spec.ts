import { describe, it, expect } from 'vitest'
import {
  bytesToBase64, base64ToBytes, bytesToBase64Url,
  hexDecodeToBytes, bytesToHex,
  unicodeEscapeEncode, unicodeEscapeDecode,
  quotedPrintableEncode, quotedPrintableDecode,
  hexdump
} from './base'

describe('base64', () => {
  it('round-trip ASCII', () => {
    const bytes = new TextEncoder().encode('Hello, World!')
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
  })

  it('round-trip 中文与 emoji', () => {
    const bytes = new TextEncoder().encode('叮咚 🔔 中文')
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
  })

  it('空输入', () => {
    expect(base64ToBytes('')).toEqual(new Uint8Array(0))
    expect(bytesToBase64(new Uint8Array(0))).toBe('')
  })

  it('容忍内部空白', () => {
    expect(base64ToBytes('SGVs bG8=')).toEqual(new TextEncoder().encode('Hello'))
  })

  it('非法字符抛错', () => {
    expect(() => base64ToBytes('!!not-base64!!')).toThrow('非法的 Base64 输入')
  })

  it('长度模 4 余 1 抛错', () => {
    expect(() => base64ToBytes('ABC')).not.toThrow()
    expect(() => base64ToBytes('ABCDE')).toThrow('非法的 Base64 输入')
  })

  it('缺 padding 可解码', () => {
    expect(base64ToBytes('SGVsbG8')).toEqual(new TextEncoder().encode('Hello'))
  })
})

describe('base64url', () => {
  it('round-trip 含 +/ 边界字节', () => {
    const bytes = Uint8Array.from([251, 255, 190, 239, 62, 63])
    const encoded = bytesToBase64Url(bytes)
    expect(encoded).not.toContain('+')
    expect(encoded).not.toContain('/')
    expect(encoded).not.toContain('=')
    expect(base64ToBytes(encoded, true)).toEqual(bytes)
  })

  it('url 安全字母表解码', () => {
    expect(base64ToBytes('SGVsbG8', true)).toEqual(new TextEncoder().encode('Hello'))
  })

  it('非法字符抛错', () => {
    expect(() => base64ToBytes('a+b/c=', true)).toThrow('非法的 Base64URL 输入')
  })
})

describe('hex', () => {
  it('round-trip', () => {
    const bytes = Uint8Array.from([0x00, 0x1f, 0x8b, 0xff, 0x0a])
    expect(hexDecodeToBytes(bytesToHex(bytes))).toEqual(bytes)
  })

  it('容忍空白分隔', () => {
    expect(hexDecodeToBytes('48 65 6C 6C 6F')).toEqual(new TextEncoder().encode('Hello'))
  })

  it('容忍 0x 与 \\x 前缀', () => {
    expect(hexDecodeToBytes('0x48 0x65')).toEqual(new TextEncoder().encode('He'))
    expect(hexDecodeToBytes('\\x48\\x65')).toEqual(new TextEncoder().encode('He'))
  })

  it('奇长抛错', () => {
    expect(() => hexDecodeToBytes('ABC')).toThrow('偶数')
  })

  it('非十六进制字符抛错', () => {
    expect(() => hexDecodeToBytes('ZZ')).toThrow('非十六进制')
  })

  it('小写输入', () => {
    expect(hexDecodeToBytes('48656c6c6f')).toEqual(new TextEncoder().encode('Hello'))
  })
})

describe('unicode 转义', () => {
  it('round-trip ASCII 不变', () => {
    expect(unicodeEscapeEncode('Hello')).toBe('Hello')
    expect(unicodeEscapeDecode('Hello')).toBe('Hello')
  })

  it('编码非 ASCII', () => {
    expect(unicodeEscapeEncode('中')).toBe('\\u4e2d')
    expect(unicodeEscapeEncode('🔔')).toBe('\\ud83d\\udd14')
  })

  it('解码含增补平面', () => {
    expect(unicodeEscapeDecode('\\u4e2d')).toBe('中')
    expect(unicodeEscapeDecode('\\ud83d\\udd14')).toBe('🔔')
  })

  it('解码 \\xXX', () => {
    expect(unicodeEscapeDecode('\\x41BC')).toBe('ABC')
  })

  it('round-trip 混合', () => {
    const text = 'a中b🔔c'
    expect(unicodeEscapeDecode(unicodeEscapeEncode(text))).toBe(text)
  })
})

describe('quoted-printable', () => {
  it('round-trip 纯文本', () => {
    const bytes = new TextEncoder().encode('Hello, World!')
    expect(quotedPrintableDecode(quotedPrintableEncode(bytes))).toEqual(bytes)
  })

  it('编码等号与不可打印字节', () => {
    expect(quotedPrintableEncode(Uint8Array.from([0x3d, 0x00, 0xff, 0x0a]))).toBe('=3D=00=FF\n')
  })

  it('解码软换行', () => {
    expect(quotedPrintableDecode(new TextEncoder().encode('AB=\nCD'))).toEqual(new TextEncoder().encode('ABCD'))
  })

  it('非法 = 序列抛错', () => {
    expect(() => quotedPrintableDecode(new TextEncoder().encode('AB=ZZ'))).toThrow('Quoted-Printable')
    expect(() => quotedPrintableDecode(new TextEncoder().encode('AB='))).toThrow('Quoted-Printable')
  })

  it('round-trip 长行触发软换行', () => {
    const bytes = new TextEncoder().encode('A'.repeat(200))
    const encoded = quotedPrintableEncode(bytes)
    expect(encoded).toContain('=\n')
    expect(quotedPrintableDecode(new TextEncoder().encode(encoded))).toEqual(bytes)
  })
})

describe('hexdump', () => {
  it('输出偏移与 ASCII 列', () => {
    const { text, truncated } = hexdump(new TextEncoder().encode('Hi'))
    expect(text).toContain('00000000')
    expect(text).toContain('48 69')
    expect(text).toContain('Hi')
    expect(truncated).toBe(false)
  })

  it('超限截断标记', () => {
    const { truncated } = hexdump(new Uint8Array(100), 16)
    expect(truncated).toBe(true)
  })

  it('非打印字符显示为点', () => {
    const { text } = hexdump(Uint8Array.from([0x00, 0x41]))
    expect(text.trimEnd()).toContain('.A')
  })
})
