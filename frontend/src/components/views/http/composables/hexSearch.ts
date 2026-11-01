import { HEX_ASCII_START, type HexLine } from './useHexDump'
import { escapeHtml, type TextSearchResult } from './useTextSearch'
import type { HexRegion } from './hexSelection'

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
