import { describe, expect, it } from 'vitest'

import { sanitizeFileExtension } from './fileExtension'

describe('sanitizeFileExtension', () => {
  it('keeps known extensions and lowercases them', () => {
    expect(sanitizeFileExtension('html')).toBe('html')
    expect(sanitizeFileExtension('PNG')).toBe('png')
    expect(sanitizeFileExtension('woff2')).toBe('woff2')
  })

  it('rejects pseudo extensions like UUIDs', () => {
    expect(sanitizeFileExtension('A2450BEC-5595-40BA-9F13-D9EC6AB74B9F')).toBe('')
    expect(sanitizeFileExtension('abcdefghijk')).toBe('')
    expect(sanitizeFileExtension('ht-ml')).toBe('')
    expect(sanitizeFileExtension('js%20')).toBe('')
  })

  it('handles empty and nullish input', () => {
    expect(sanitizeFileExtension('')).toBe('')
    expect(sanitizeFileExtension(undefined)).toBe('')
    expect(sanitizeFileExtension(null)).toBe('')
    expect(sanitizeFileExtension('  ')).toBe('')
  })
})
