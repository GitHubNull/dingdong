import { lcsDiff } from './lcs'

export interface ByteRange {
  start: number
  end: number
}

export interface ByteDiffResult {
  prefixLen: number
  suffixLen: number
  changedA: ByteRange[]
  changedB: ByteRange[]
  similarity: number
  degraded: boolean
}

export function byteDiff(a: Uint8Array, b: Uint8Array): ByteDiffResult {
  const m = a.length
  const n = b.length
  let prefixLen = 0
  const preMax = Math.min(m, n)
  while (prefixLen < preMax && a[prefixLen] === b[prefixLen]) prefixLen++
  let suffixLen = 0
  while (suffixLen < m - prefixLen && suffixLen < n - prefixLen &&
    a[m - 1 - suffixLen] === b[n - 1 - suffixLen]) suffixLen++

  const midA = Array.from(a.subarray(prefixLen, m - suffixLen))
  const midB = Array.from(b.subarray(prefixLen, n - suffixLen))
  const { rows, degraded } = lcsDiff(midA, midB, x => String(x))

  const changedA: ByteRange[] = []
  const changedB: ByteRange[] = []
  let aRun = -1
  let bRun = -1
  let i = 0
  let j = 0
  const flush = () => {
    if (aRun >= 0) {
      changedA.push({ start: prefixLen + aRun, end: prefixLen + i })
      aRun = -1
    }
    if (bRun >= 0) {
      changedB.push({ start: prefixLen + bRun, end: prefixLen + j })
      bRun = -1
    }
  }
  for (const r of rows) {
    if (r.type === 'equal') {
      flush()
      i++
      j++
    } else if (r.type === 'removed') {
      if (aRun < 0) aRun = i
      i++
    } else {
      if (bRun < 0) bRun = j
      j++
    }
  }
  flush()

  const changedTotal = changedA.reduce((s, r) => s + r.end - r.start, 0) +
    changedB.reduce((s, r) => s + r.end - r.start, 0)
  // 与词/行档统一为 0-100 百分比口径
  const similarity = m + n === 0 ? 100 : (1 - changedTotal / (m + n)) * 100
  return { prefixLen, suffixLen, changedA, changedB, similarity, degraded }
}

export interface HexCell {
  byte: number
  changed: boolean
}

export interface HexRow {
  offset: number
  cells: HexCell[]
  ascii: string
}

export function bytesToHexRows(bytes: Uint8Array, ranges: ByteRange[], bytesPerRow = 16): HexRow[] {
  const rows: HexRow[] = []
  for (let offset = 0; offset < bytes.length; offset += bytesPerRow) {
    const cells: HexCell[] = []
    const chars: string[] = []
    const limit = Math.min(offset + bytesPerRow, bytes.length)
    for (let k = offset; k < limit; k++) {
      const byte = bytes[k]
      cells.push({ byte, changed: inRanges(k, ranges) })
      chars.push(byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.')
    }
    rows.push({ offset, cells, ascii: chars.join('') })
  }
  return rows
}

function inRanges(index: number, ranges: ByteRange[]): boolean {
  for (const r of ranges) {
    if (index >= r.start && index < r.end) return true
    if (r.start > index) break
  }
  return false
}
