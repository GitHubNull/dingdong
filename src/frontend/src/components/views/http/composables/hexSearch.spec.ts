import { describe, expect, it } from 'vitest'
import { buildHexModel, buildHexModelFromBytes } from './useHexDump'
import { findHexByteMatches, highlightHexRegion, parseHexByteQuery } from './hexSearch'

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

describe('parseHexByteQuery', () => {
  it('accepts spaced, compact and 0x prefixed byte queries', () => {
    expect(Array.from(parseHexByteQuery('48 65')!)).toEqual([0x48, 0x65])
    expect(Array.from(parseHexByteQuery('4865')!)).toEqual([0x48, 0x65])
    expect(Array.from(parseHexByteQuery('0x48 0x65')!)).toEqual([0x48, 0x65])
    expect(Array.from(parseHexByteQuery('48:65')!)).toEqual([0x48, 0x65])
  })

  it('rejects odd length and non-hex queries', () => {
    expect(parseHexByteQuery('48 6')).toBeNull()
    expect(parseHexByteQuery('hello')).toBeNull()
    expect(parseHexByteQuery('')).toBeNull()
  })
})

describe('findHexByteMatches', () => {
  it('maps byte matches back to formatted text offsets', () => {
    const model = buildHexModel('Hello')
    const results = findHexByteMatches(model, new Uint8Array([0x48, 0x65]))
    expect(results.length).toBe(1)
    expect(model.searchText.slice(results[0].start, results[0].end)).toBe('48 65')
  })

  it('matches across the 8-byte group gap within one line', () => {
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => i)
    const model = buildHexModelFromBytes(bytes)
    const results = findHexByteMatches(model, new Uint8Array([7, 8]))
    expect(results.length).toBe(1)
    expect(model.searchText.slice(results[0].start, results[0].end)).toBe('07  08')
  })

  it('does not match across lines and finds overlapping occurrences', () => {
    const model = buildHexModel('ABABAB')
    const results = findHexByteMatches(model, new Uint8Array([0x41, 0x42]))
    expect(results.length).toBe(3)
    const tooLong = findHexByteMatches(model, new Uint8Array(17))
    expect(tooLong.length).toBe(0)
  })
})

