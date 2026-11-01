import { describe, expect, it } from 'vitest'
import { buildHexModel } from './useHexDump'
import { highlightHexRegion } from './hexSearch'

describe('highlightHexRegion', () => {
  it('escapes cell content without changing search offsets', () => {
    const model = buildHexModel('<&>')
    const line = model.lines[0]
    const start = model.searchText.indexOf('<&>')
    const html = highlightHexRegion(line, 'ascii', [{ start, end: start + 3 }], 0)
    expect(html).toContain('<span class="search-highlight-current">&lt;&amp;&gt;</span>')
  })

  it('clips a match at the Hex and ASCII region boundaries', () => {
    const model = buildHexModel('A')
    const line = model.lines[0]
    const html = highlightHexRegion(line, 'hex', [{ start: 0, end: 4 }], 0)
    expect(html).toContain('<span class="search-highlight-current">41  </span>')
    expect(html).not.toContain('|</span>')
  })

  it('returns escaped plain text when there are no matches', () => {
    const line = buildHexModel('<').lines[0]
    expect(highlightHexRegion(line, 'ascii', [], 0)).toContain('&lt;')
  })
})
