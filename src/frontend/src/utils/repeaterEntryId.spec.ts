import { describe, expect, it } from 'vitest'

import { newRepeaterEntryId } from './repeaterEntryId'

describe('newRepeaterEntryId', () => {
  it('默认使用 repeater 前缀', () => {
    expect(newRepeaterEntryId()).toMatch(/^repeater-\d+-[a-z0-9]+$/)
  })

  it('支持自定义前缀', () => {
    expect(newRepeaterEntryId('session')).toMatch(/^session-\d+-[a-z0-9]+$/)
  })

  it('连续调用生成互不相同的 id', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newRepeaterEntryId()))
    expect(ids.size).toBe(200)
  })
})
