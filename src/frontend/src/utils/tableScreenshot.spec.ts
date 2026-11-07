import { describe, expect, it } from 'vitest'
import { dataUrlToBytes, findCaptureTarget } from './tableScreenshot'

function fakeRoot(table: unknown): HTMLElement {
  return { querySelector: () => table } as unknown as HTMLElement
}

describe('findCaptureTarget', () => {
  it('prefers the inner table element', () => {
    const table = {}
    const root = fakeRoot(table)
    expect(findCaptureTarget(root)).toBe(table)
  })

  it('falls back to the wrapper when no table exists', () => {
    const root = fakeRoot(null)
    expect(findCaptureTarget(root)).toBe(root)
  })
})

describe('dataUrlToBytes', () => {
  it('decodes a png data url without fetch', () => {
    const bytes = dataUrlToBytes('data:image/png;base64,iVBORw0KGgo=')
    expect(Array.from(bytes)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  })

  it('returns empty bytes for a malformed data url', () => {
    expect(dataUrlToBytes('data:image/png;base64,').length).toBe(0)
  })
})
