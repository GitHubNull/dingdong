import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getUiSettings: vi.fn(),
  saveUiSettings: vi.fn()
}))
const toastApi = vi.hoisted(() => ({ warning: vi.fn() }))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: api
}))
vi.mock('@/composables/useToast', () => ({
  toast: toastApi
}))
vi.mock('@/i18n', () => ({
  i18n: { global: { t: (key: string) => key } }
}))

import { navigationStore } from './navigation'
import { onboardingStore } from './onboarding'

const settings = {
  version: 2,
  language: 'zh-CN',
  codeFont: { family: 'Monaco', size: 13, lineHeight: 1.4 },
  showSessionEntry: true,
  showAuthzEntry: false,
  repeaterAutoJump: false,
  onboardingCompleted: false,
  startupSound: { enabled: true, preset: 'moyeBell' }
}

describe('onboardingStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    onboardingStore.resetForTests()
    navigationStore.setModuleGuard(null)
    navigationStore.currentMenu.value = 'proxy'
    navigationStore.activePluginTab.value = ''
    navigationStore.activeProxyTab.value = 'http-history'
    navigationStore.requestedSetting.value = null
    api.getUiSettings.mockResolvedValue(settings)
    api.saveUiSettings.mockImplementation(async (value) => value)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('starts once after successful UI settings bootstrap', () => {
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()
    onboardingStore.maybeAutoStart()

    expect(onboardingStore.active.value).toBe(true)
    expect(onboardingStore.stepIndex.value).toBe(0)
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('does not auto-start when completed or configuration is unavailable', () => {
    onboardingStore.configure(true)
    onboardingStore.maybeAutoStart()
    expect(onboardingStore.active.value).toBe(false)

    onboardingStore.resetForTests()
    onboardingStore.markUnavailable()
    onboardingStore.maybeAutoStart()
    expect(onboardingStore.active.value).toBe(false)
  })

  it('navigates through proxy, certificate, history, intercept and repeater steps', () => {
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()

    onboardingStore.next()
    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(navigationStore.activeProxyTab.value).toBe('http-history')

    onboardingStore.next()
    expect(navigationStore.currentMenu.value).toBe('settings')
    expect(navigationStore.requestedSetting.value?.name).toBe('certificate')

    onboardingStore.next()
    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(navigationStore.activeProxyTab.value).toBe('http-history')

    onboardingStore.next()
    expect(navigationStore.activeProxyTab.value).toBe('intercept')

    onboardingStore.next()
    expect(navigationStore.currentMenu.value).toBe('repeater')

    onboardingStore.previous()
    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(navigationStore.activeProxyTab.value).toBe('intercept')
  })

  it('persists completion against the latest settings snapshot', async () => {
    const latest = { ...settings, language: 'en-US', onboardingCompleted: false }
    api.getUiSettings.mockResolvedValue(latest)
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()

    await onboardingStore.finish()

    expect(api.saveUiSettings).toHaveBeenCalledWith({ ...latest, onboardingCompleted: true })
    expect(onboardingStore.completed.value).toBe(true)
    expect(onboardingStore.active.value).toBe(false)
  })

  it('closes only for this session when persistence fails', async () => {
    api.saveUiSettings.mockRejectedValue(new Error('read only'))
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()

    await onboardingStore.skip()
    expect(onboardingStore.active.value).toBe(false)
    expect(onboardingStore.completed.value).toBe(false)
    expect(toastApi.warning).toHaveBeenCalledWith('help.onboarding.persistFailed')

    onboardingStore.maybeAutoStart()
    expect(onboardingStore.active.value).toBe(false)
  })

  it('replaying a completed guide does not write settings again', async () => {
    onboardingStore.configure(true)
    onboardingStore.start()
    expect(onboardingStore.active.value).toBe(true)

    await onboardingStore.finish()
    expect(api.saveUiSettings).not.toHaveBeenCalled()
    expect(onboardingStore.active.value).toBe(false)
  })
})
