import { describe, expect, it } from 'vitest'
import {
  buildHexModel,
  buildHexModelFromBytes,
  HEX_COLUMN_STARTS,
  HEX_LINE_TEXT_WIDTH,
  hexLineText
} from './useHexDump'

describe('buildHexModel', () => {
  it('handles empty content', () => {
    const model = buildHexModel('')
    expect(model.lines).toEqual([])
    expect(model.searchText).toBe('')
    expect(model.addressWidth).toBe(4)
  })

  it('formats uppercase hex, ASCII and a four-digit address', () => {
    const model = buildHexModel('AB\x00')
    expect(model.lines[0].address).toBe('0000')
    expect(model.lines[0].hex.startsWith('41 42 00 ')).toBe(true)
    expect(model.lines[0].ascii.startsWith('AB.')).toBe(true)
    expect(model.searchText).toBe(hexLineText(model.lines[0]))
  })

  it('dumps raw bytes without UTF-8 conversion', () => {
    const model = buildHexModelFromBytes(new Uint8Array([0, 159, 255]))
    expect(model.lines[0].hex.startsWith('00 9F FF ')).toBe(true)
    expect(model.lines[0].ascii.startsWith('...')).toBe(true)
  })

  it('encodes UTF-8 bytes rather than UTF-16 code units', () => {
    const model = buildHexModel('你好')
    expect(model.bytes.length).toBe(6)
    expect(model.lines[0].hex.startsWith('E4 BD A0 E5 A5 BD ')).toBe(true)
    expect(model.lines[0].ascii.startsWith('......')).toBe(true)
  })

  it('groups eight bytes and pads the final line', () => {
    const model = buildHexModel('abcdefghijklmnopq')
    expect(model.lines).toHaveLength(2)
    expect(model.lines[0].hex.startsWith('61 62 63 64 65 66 67 68  69')).toBe(true)
    expect(model.lines[1].address).toBe('0010')
    expect(model.lines[1].byteCount).toBe(1)
    expect(model.lines[1].hex).toHaveLength(49)
    expect(model.lines[1].ascii).toHaveLength(16)
    expect(model.lines[1].textStart).toBe(HEX_LINE_TEXT_WIDTH + 1)
  })

  it('places each column start at the first digit of its byte', () => {
    const line = buildHexModel('A'.repeat(16)).lines[0]
    expect(HEX_COLUMN_STARTS[8]).toBe(25)
    HEX_COLUMN_STARTS.forEach(start => {
      expect(line.hex.slice(start, start + 2)).toBe('41')
    })
  })

  it('expands every address together beyond four hex digits', () => {
    const model = buildHexModel('a'.repeat(65537))
    expect(model.addressWidth).toBe(5)
    expect(model.lines[0].address).toBe('00000')
    expect(model.lines.at(-1)?.address).toBe('10000')
  })
})
