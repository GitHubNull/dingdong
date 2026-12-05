import { beforeEach, describe, expect, it } from 'vitest'

import { moduleVisibility, setSessionEntryVisible } from './moduleVisibility'
import { navigationStore } from './navigation'

describe('moduleVisibility', () => {
  beforeEach(() => {
    navigationStore.currentMenu.value = 'proxy'
    navigationStore.activePluginTab.value = ''
    setSessionEntryVisible(true)
  })

  it('默认可见并允许进入会话模块', () => {
    expect(moduleVisibility.sessionEntryVisible.value).toBe(true)
    navigationStore.openModule('session')
    expect(navigationStore.currentMenu.value).toBe('session')
  })

  it('隐藏后进入会话模块降级到抓包页', () => {
    setSessionEntryVisible(false)
    navigationStore.openModule('session')
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('隐藏瞬间正停留在会话页时回退', () => {
    navigationStore.openModule('session')
    setSessionEntryVisible(false)
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('隐藏不影响已打开的插件工作区', () => {
    navigationStore.openModule('session')
    navigationStore.openPluginTab('demo')
    setSessionEntryVisible(false)
    expect(navigationStore.activePluginTab.value).toBe('demo')
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('重新显示后恢复进入', () => {
    setSessionEntryVisible(false)
    setSessionEntryVisible(true)
    navigationStore.openModule('session')
    expect(navigationStore.currentMenu.value).toBe('session')
  })
})
