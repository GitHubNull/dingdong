import { describe, expect, it } from 'vitest'
import { parseExtensionList, toDateTimeLocal } from './AdvancedMetadataFilterForm.vue'

describe('advanced metadata form helpers', () => {
  it('formats datetime-local values in local time instead of UTC', () => {
    const value = new Date(2026, 0, 2, 3, 4, 5)
    expect(toDateTimeLocal(value)).toBe('2026-01-02T03:04')
    expect(toDateTimeLocal(undefined)).toBe('')
    expect(toDateTimeLocal(new Date('invalid'))).toBe('')
  })

  it('parses comma or whitespace separated extensions and removes duplicates', () => {
    expect(parseExtensionList(' .js, css  (none), .JS, , svg ')).toEqual([
      '.js', 'css', '(none)', '.JS', 'svg'
    ])
    expect(parseExtensionList('js, js (none)')).toEqual(['js', '(none)'])
    expect(parseExtensionList(' ,  ')).toEqual([])
  })
})
