import { describe, expect, it } from 'vitest'
import { scrollOffsetStyle } from './messageScreenshot'

describe('scrollOffsetStyle', () => {
  it('offsets frozen content by the current scroll position', () => {
    expect(scrollOffsetStyle(120, 4)).toBe('position:relative;top:-120px;left:-4px;')
  })

  it('keeps zero offsets at the origin', () => {
    expect(scrollOffsetStyle(0, 0)).toBe('position:relative;top:0px;left:0px;')
  })
})
