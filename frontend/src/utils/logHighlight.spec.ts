import { describe, expect, it } from 'vitest'
import { compileSearch, levelClassOf, tokenizeLogEntry, tokenizeMessage } from './logHighlight'

const entry = {
  time: '2026-11-02 08:30:00.12345',
  level: 'INFO',
  target: 'dingdong_lib::proxy',
  message: 'forwarded request to https://example.com/api in 42ms'
}

describe('compileSearch', () => {
  it('returns null for empty query', () => {
    expect(compileSearch('', { caseSensitive: false, regex: false })).toBeNull()
  })

  it('escapes literal special characters', () => {
    const regex = compileSearch('a.b(c)', { caseSensitive: true, regex: false })!
    expect(regex.test('a.b(c)')).toBe(true)
    expect(regex.test('aXbYc')).toBe(false)
  })

  it('honors case sensitivity', () => {
    const insensitive = compileSearch('Token', { caseSensitive: false, regex: false })!
    expect(insensitive.test('token')).toBe(true)
    const sensitive = compileSearch('Token', { caseSensitive: true, regex: false })!
    expect(sensitive.test('token')).toBe(false)
  })

  it('returns null for invalid regex', () => {
    expect(compileSearch('(', { caseSensitive: false, regex: true })).toBeNull()
  })
})

describe('levelClassOf', () => {
  it('maps levels to color classes', () => {
    expect(levelClassOf('ERROR')).toBe('level-error')
    expect(levelClassOf('WARN')).toBe('level-warn')
    expect(levelClassOf('INFO')).toBe('level-info')
    expect(levelClassOf('DEBUG')).toBe('level-debug')
    expect(levelClassOf('TRACE')).toBe('level-trace')
    expect(levelClassOf('UNKNOWN')).toBe('level-info')
  })
})

describe('tokenizeMessage', () => {
  it('colors urls numbers and quotes', () => {
    const tokens = tokenizeMessage('see https://a.io/x and 42 retries "quoted"', null)
    const byClass = (cls: string) => tokens.filter((token) => token.cls === cls).map((t) => t.text)
    expect(byClass('msg-url')).toEqual(['https://a.io/x'])
    expect(byClass('msg-num')).toEqual(['42'])
    expect(byClass('msg-quote')).toEqual(['"quoted"'])
  })

  it('overlays search hits across token boundaries', () => {
    const tokens = tokenizeMessage('total 200 ok', compileSearch('l 20', { caseSensitive: false, regex: false }))
    const hit = tokens.filter((token) => token.cls === 'hit').map((t) => t.text).join('')
    expect(hit.toLowerCase()).toContain('l 20')
  })

  it('returns plain message tokens without search', () => {
    const tokens = tokenizeMessage('plain text', null)
    expect(tokens).toEqual([{ text: 'plain text', cls: 'msg' }])
  })
})

describe('tokenizeLogEntry', () => {
  it('emits structured tokens for each field', () => {
    const tokens = tokenizeLogEntry(entry, null)
    expect(tokens[0]).toEqual({ text: entry.time, cls: 'time' })
    expect(tokens[2]).toEqual({ text: 'INFO ', cls: 'level-info' })
    expect(tokens[4]).toEqual({ text: '[dingdong_lib::proxy]', cls: 'target' })
    const messageText = tokens
      .slice(6)
      .map((token) => token.text)
      .join('')
    expect(messageText).toBe(entry.message)
  })

  it('highlights search matches inside the message', () => {
    const tokens = tokenizeLogEntry(entry, compileSearch('example', { caseSensitive: false, regex: false }))
    expect(tokens.some((token) => token.cls === 'hit')).toBe(true)
  })
})
