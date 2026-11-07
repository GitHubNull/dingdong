import { describe, expect, it } from 'vitest'
import { buildHexModel } from './useHexDump'
import {
  byteFromHexCharacter,
  byteIndexFromColumn,
  hexCharacterForByte,
  normalizeByteRange,
  selectionForLine
} from './hexSelection'

describe('hex selection mapping', () => {
  it('maps both hex characters and grouping boundaries to bytes', () => {
    expect(byteFromHexCharacter(0)).toBe(0)
    expect(byteFromHexCharacter(1)).toBe(0)
    expect(byteFromHexCharacter(21)).toBe(7)
    expect(byteFromHexCharacter(24)).toBe(8)
    expect(byteFromHexCharacter(25)).toBe(8)
    expect(byteFromHexCharacter(48)).toBe(15)
    expect(hexCharacterForByte(7)).toBe(21)
    expect(hexCharacterForByte(8)).toBe(25)
  })

  it('maps hex and ASCII columns to the same absolute byte', () => {
    const line = buildHexModel('abcdefghijklmnopq').lines[0]
    expect(byteIndexFromColumn(line, 'hex', 25)).toBe(8)
    expect(byteIndexFromColumn(line, 'ascii', 8)).toBe(8)
  })

  it('clamps the final partial line to its last real byte', () => {
    const line = buildHexModel('abcdefghijklmnopq').lines[1]
    expect(byteIndexFromColumn(line, 'hex', 48)).toBe(16)
    expect(byteIndexFromColumn(line, 'ascii', 15)).toBe(16)
  })

  it('normalizes reverse ranges and clamps content bounds', () => {
    expect(normalizeByteRange(20, 4, 17)).toEqual({ start: 4, end: 16 })
    expect(normalizeByteRange(0, 0, 0)).toBeNull()
  })

  it('intersects cross-line ranges', () => {
    const model = buildHexModel('a'.repeat(32))
    const range = { start: 7, end: 17 }
    expect(selectionForLine(model.lines[0], range)).toEqual({ start: 7, end: 15 })
    expect(selectionForLine(model.lines[1], range)).toEqual({ start: 0, end: 1 })
  })
})
