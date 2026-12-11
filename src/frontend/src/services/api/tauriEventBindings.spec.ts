import { afterEach, describe, expect, it, vi } from 'vitest'

import { authzTauriApi } from './authzTauriApi'
import { bindTauriEvent, hasTauriEventBinder } from './tauriEventBindings'
import { WEB_DEBUG_EVENT_MAP } from './webDebugEventMap'

describe('tauriEventBindings', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('权限测试三个事件接线到 authzTauriApi 的本地订阅', () => {
    const onProgress = vi.spyOn(authzTauriApi, 'onProgress')
    const onFinished = vi.spyOn(authzTauriApi, 'onFinished')
    const onTargetsChanged = vi.spyOn(authzTauriApi, 'onTargetsChanged')

    const cb = vi.fn()
    bindTauriEvent('authzProgress', cb)
    bindTauriEvent('authzFinished', cb)
    bindTauriEvent('authzTargetsChanged', cb)

    expect(onProgress).toHaveBeenCalledWith(cb)
    expect(onFinished).toHaveBeenCalledWith(cb)
    // targetsChanged 为无参回调，经包装后仍能触达原回调
    const wrapped = onTargetsChanged.mock.calls[0][0] as () => void
    wrapped()
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('调试桥转发的每个事件在桌面端都有绑定', () => {
    for (const eventName of Object.values(WEB_DEBUG_EVENT_MAP)) {
      expect(hasTauriEventBinder(eventName), `missing desktop binder for ${eventName}`).toBe(true)
    }
  })

  it('未注册的事件名打印告警且不再静默吞掉', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => bindTauriEvent('noSuchEvent', () => {})).not.toThrow()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('noSuchEvent'))
  })
})
