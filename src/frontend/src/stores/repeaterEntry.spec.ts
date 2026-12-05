import { beforeEach, describe, expect, it } from 'vitest'

import { repeaterEntry } from './repeaterEntry'

describe('repeaterEntry', () => {
  beforeEach(() => {
    repeaterEntry.setAutoJumpAfterSend(false)
    repeaterEntry.pendingFocusId.value = null
  })

  it('自动跳转关闭时不登记待定位条目', () => {
    repeaterEntry.notifySentToRepeater('repeater-1-a')
    expect(repeaterEntry.pendingFocusId.value).toBeNull()
  })

  it('自动跳转开启时登记待定位条目', () => {
    repeaterEntry.setAutoJumpAfterSend(true)
    repeaterEntry.notifySentToRepeater('repeater-1-a')
    expect(repeaterEntry.pendingFocusId.value).toBe('repeater-1-a')
  })

  it('consumeFocus 只清除匹配的 id', () => {
    repeaterEntry.setAutoJumpAfterSend(true)
    repeaterEntry.notifySentToRepeater('repeater-1-a')

    repeaterEntry.consumeFocus('repeater-other')
    expect(repeaterEntry.pendingFocusId.value).toBe('repeater-1-a')

    repeaterEntry.consumeFocus('repeater-1-a')
    expect(repeaterEntry.pendingFocusId.value).toBeNull()
  })
})
