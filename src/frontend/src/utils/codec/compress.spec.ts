import { describe, it, expect } from 'vitest'
import {
  gzipEncode, gzipDecode, zlibEncode, zlibDecode, deflateEncode, deflateDecode
} from './compress'
import { hashHex, crc32Hex } from './hash'

const SAMPLE = '叮咚 gzip 测试 123 !@#'

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

describe('gzip', () => {
  it('round-trip 文本', () => {
    const bytes = utf8(SAMPLE)
    expect(gzipDecode(gzipEncode(bytes))).toEqual(bytes)
  })

  it('带 gzip 魔数', () => {
    expect(gzipEncode(utf8('x'))[0]).toBe(0x1f)
    expect(gzipEncode(utf8('x'))[1]).toBe(0x8b)
  })

  it('非 gzip 数据抛错', () => {
    expect(() => gzipDecode(utf8('not gzip'))).toThrow('Gzip 解压失败')
  })
})

describe('zlib', () => {
  it('round-trip 文本', () => {
    const bytes = utf8(SAMPLE)
    expect(zlibDecode(zlibEncode(bytes))).toEqual(bytes)
  })

  it('非 zlib 数据抛错', () => {
    expect(() => zlibDecode(utf8('not zlib'))).toThrow('Zlib 解压失败')
  })
})

describe('deflate', () => {
  it('round-trip 文本', () => {
    const bytes = utf8(SAMPLE)
    expect(deflateDecode(deflateEncode(bytes))).toEqual(bytes)
  })

  it('raw  deflate 无 zlib 头', () => {
    const raw = deflateEncode(utf8('x'))
    expect(raw[0]).not.toBe(0x78)
  })

  it('非 deflate 数据抛错', () => {
    expect(() => deflateDecode(utf8('not deflate'))).toThrow('Deflate 解压失败')
  })
})

describe('哈希', () => {
  it('md5 已知向量', () => {
    expect(hashHex('md5', utf8('abc'))).toBe('900150983CD24FB0D6963F7D28E17F72')
    expect(hashHex('md5', utf8(''))).toBe('D41D8CD98F00B204E9800998ECF8427E')
  })

  it('sha1 已知向量', () => {
    expect(hashHex('sha1', utf8('abc'))).toBe('A9993E364706816ABA3E25717850C26C9CD0D89D')
  })

  it('sha256 已知向量', () => {
    expect(hashHex('sha256', utf8(''))).toBe('E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855')
  })

  it('sha384 已知向量', () => {
    expect(hashHex('sha384', utf8('abc'))).toBe('CB00753F45A35E8BB5A03D699AC65007272C32AB0EDED1631A8B605A43FF5BED8086072BA1E7CC2358BAECA134C825A7')
  })

  it('sha512 已知向量', () => {
    expect(hashHex('sha512', utf8('abc'))).toBe('DDAF35A193617ABACC417349AE20413112E6FA4E89A97EA20A9EEEE64B55D39A2192992A274FC1A836BA3C23A3FEEBBD454D4423643CE80E2A9AC94FA54CA49F')
  })

  it('crc32 已知向量', () => {
    expect(crc32Hex(utf8('123456789'))).toBe('CBF43926')
    expect(crc32Hex(utf8(''))).toBe('00000000')
  })

  it('中文输入', () => {
    expect(hashHex('md5', utf8('叮咚'))).toBe(hashHex('md5', utf8('叮咚')))
    expect(hashHex('sha256', utf8('叮咚'))).not.toBe(hashHex('sha256', utf8('叮叮')))
  })
})
