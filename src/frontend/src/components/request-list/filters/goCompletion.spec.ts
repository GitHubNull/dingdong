import { describe, expect, it } from 'vitest'
import type { CompletionContext } from '@codemirror/autocomplete'
import { goCompletion, HISTORY_ITEM_FIELDS } from './goCompletion'

function contextAt(text: string): CompletionContext {
  return {
    pos: text.length,
    matchBefore(regex: RegExp) {
      const match = regex.exec(text)
      return match ? { from: match.index, to: text.length, text: match[0] } : null
    }
  } as CompletionContext
}

describe('Go filter completions', () => {
  it('exposes every protocol HistoryItem field with its Go type', () => {
    const result = goCompletion(contextAt('return item.'))
    expect(result?.options).toHaveLength(24)
    expect(HISTORY_ITEM_FIELDS.map(field => field.name)).toContain('DurationMS')
    expect(result?.options.find(option => option.label === 'ResponseBody')?.detail).toBe('[]byte')
    expect(result?.options.find(option => option.label === 'ListenerPort')?.detail).toBe('*uint16')
  })

  it('starts completion at the property prefix', () => {
    const text = 'return item.RequestB'
    const result = goCompletion(contextAt(text))
    expect(result?.from).toBe(text.length - 'RequestB'.length)
  })

  it('does not expose HistoryItem fields on unrelated receivers', () => {
    expect(goCompletion(contextAt('return request.'))).toBeNull()
  })

  it('offers the matches entry snippet', () => {
    const result = goCompletion(contextAt('func mat'))
    expect(result?.from).toBe(0)
    expect(result?.options[0].label).toBe('matches')
    expect(result?.options[0].type).toBe('function')
  })
})
