import { beforeEach, describe, expect, it } from 'vitest'

import { navigationStore } from './navigation'

describe('navigationStore', () => {
  beforeEach(() => {
    navigationStore.setModuleGuard(null)
    navigationStore.currentMenu.value = 'proxy'
    navigationStore.activePluginTab.value = ''
    navigationStore.activeProxyTab.value = 'http-history'
    navigationStore.requestedSetting.value = null
  })

  it('opens a proxy tab and clears plugin workspace', () => {
    navigationStore.openPluginTab('demo')
    navigationStore.openProxyTab('intercept')

    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(navigationStore.activeProxyTab.value).toBe('intercept')
    expect(navigationStore.activePluginTab.value).toBe('')
  })

  it('ignores unknown proxy tabs', () => {
    navigationStore.openProxyTab('unknown' as never)
    expect(navigationStore.activeProxyTab.value).toBe('http-history')
  })

  it('requests a settings page with a fresh nonce', () => {
    navigationStore.openPluginTab('demo')
    navigationStore.openSettings('certificate')
    const first = navigationStore.requestedSetting.value
    navigationStore.openSettings('certificate')
    const second = navigationStore.requestedSetting.value

    expect(navigationStore.currentMenu.value).toBe('settings')
    expect(navigationStore.activePluginTab.value).toBe('')
    expect(first?.name).toBe('certificate')
    expect(second?.name).toBe('certificate')
    expect(second?.nonce).toBeGreaterThan(first?.nonce ?? 0)
  })

  it('honors the module guard for proxy and settings navigation', () => {
    navigationStore.setModuleGuard(() => null)
    navigationStore.openProxyTab('intercept')
    navigationStore.openSettings('certificate')

    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(navigationStore.activeProxyTab.value).toBe('http-history')
    expect(navigationStore.requestedSetting.value).toBeNull()
  })
})
