import { HEX_BYTES_PER_LINE, HEX_GROUP_AFTER, HEX_TEXT_WIDTH, type HexLine } from './useHexDump'

export type HexRegion = 'hex' | 'ascii'

export interface ByteRange {
  start: number
  end: number
}

export function hexCharacterForByte(byte: number): number {
  return byte * 3 + (byte >= HEX_GROUP_AFTER ? 1 : 0)
}

export function byteFromHexCharacter(character: number): number {
  const column = Math.max(0, Math.min(HEX_TEXT_WIDTH - 1, Math.floor(character)))
  if (column === HEX_GROUP_AFTER * 3) return HEX_GROUP_AFTER
  const adjusted = column > HEX_GROUP_AFTER * 3 ? column - 1 : column
  return Math.max(0, Math.min(HEX_BYTES_PER_LINE - 1, Math.floor(adjusted / 3)))
}

export function byteIndexFromColumn(line: HexLine, region: HexRegion, character: number): number {
  const column = region === 'hex'
    ? byteFromHexCharacter(character)
    : Math.max(0, Math.min(HEX_BYTES_PER_LINE - 1, Math.floor(character)))
  return line.offset + Math.min(column, line.byteCount - 1)
}

export function normalizeByteRange(anchor: number, focus: number, byteCount: number): ByteRange | null {
  if (byteCount <= 0) return null
  const last = byteCount - 1
  const start = Math.max(0, Math.min(last, Math.min(anchor, focus)))
  const end = Math.max(0, Math.min(last, Math.max(anchor, focus)))
  return { start, end }
}

export function selectionForLine(line: HexLine, range: ByteRange | null): ByteRange | null {
  if (!range) return null
  const start = Math.max(line.offset, range.start)
  const end = Math.min(line.offset + line.byteCount - 1, range.end)
  if (start > end) return null
  return { start: start - line.offset, end: end - line.offset }
}
