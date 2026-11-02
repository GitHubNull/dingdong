import { HEX_ASCII_START, type HexLine, type HexModel } from './useHexDump'
import { escapeHtml, type TextSearchResult } from './useTextSearch'
import type { HexRegion } from './hexSelection'

/**
 * 解析十六进制字节查询：支持 "48 65"、"4865"、"0x48 0x65"、"48:65"。
 * 非纯 hex 或奇数位返回 null（调用方回退字面搜索）。
 */
export function parseHexByteQuery(query: string): Uint8Array | null {
  const compact = query.replace(/0x/gi, '').replace(/[\s,;:]+/g, '')
  if (!/^[0-9a-fA-F]+$/.test(compact) || compact.length < 2 || compact.length % 2 !== 0) {
    return null
  }
  const bytes = new Uint8Array(compact.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(compact.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

/**
 * 在 hex dump 的字节行内匹配字节序列（不跨行，支持跨 8 字节分组间隙）。
 * 返回结果坐标为 searchText 的字符偏移，供高亮/跳转复用。
 */
export function findHexByteMatches(model: HexModel, pattern: Uint8Array): TextSearchResult[] {
  if (pattern.length === 0) return []
  const results: TextSearchResult[] = []
  for (const line of model.lines) {
    const maxStart = line.byteCount - pattern.length
    for (let start = 0; start <= maxStart; start++) {
      let matched = true
      for (let j = 0; j < pattern.length; j++) {
        if (model.bytes[line.offset + start + j] !== pattern[j]) {
          matched = false
          break
        }
      }
      if (!matched) continue
      const last = start + pattern.length - 1
      const startOffset = start * 3 + (start >= 8 ? 1 : 0)
      const endOffset = last * 3 + (last >= 8 ? 1 : 0) + 2
      results.push({
        start: line.textStart + startOffset,
        end: line.textStart + endOffset
      })
    }
  }
  return results
}

export function hexByteCustomSearch(model: HexModel, query: string): TextSearchResult[] | null {
  const pattern = parseHexByteQuery(query)
  return pattern ? findHexByteMatches(model, pattern) : null
}

export function highlightHexRegion(
  line: HexLine,
  region: HexRegion,
  results: TextSearchResult[],
  currentMatch: number
): string {
  const text = region === 'hex' ? line.hex : line.ascii
  const regionStart = line.textStart + (region === 'hex' ? 0 : HEX_ASCII_START)
  const regionEnd = regionStart + text.length
  let cursor = 0
  let html = ''

  results.forEach((result, index) => {
    const start = Math.max(result.start, regionStart) - regionStart
    const end = Math.min(result.end, regionEnd) - regionStart
    if (end <= cursor || start >= text.length || end <= 0) return
    const clippedStart = Math.max(cursor, start, 0)
    html += escapeHtml(text.slice(cursor, clippedStart))
    const className = index === currentMatch ? 'search-highlight-current' : 'search-highlight'
    html += `<span class="${className}">${escapeHtml(text.slice(clippedStart, end))}</span>`
    cursor = end
  })

  return html + escapeHtml(text.slice(cursor))
}
