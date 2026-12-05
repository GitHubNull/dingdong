import { describe, expect, it } from 'vitest'

import { moduleFlash } from './moduleFlash'

describe('moduleFlash', () => {
  it('每次发送通知记录目标模块并递增节拍', () => {
    const before = moduleFlash.flashTick.value

    moduleFlash.notifyModuleSent('repeater')
    expect(moduleFlash.lastModule.value).toBe('repeater')
    expect(moduleFlash.flashTick.value).toBe(before + 1)

    moduleFlash.notifyModuleSent('decoder')
    expect(moduleFlash.lastModule.value).toBe('decoder')
    expect(moduleFlash.flashTick.value).toBe(before + 2)
  })
})
