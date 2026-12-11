// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('@/i18n', () => ({ i18n: { global: { t: (key: string) => key } } }))

const api = vi.hoisted(() => ({
  getUiSettings: vi.fn(),
  saveUiSettings: vi.fn()
}))
const toastApi = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: api }))
vi.mock('@/composables/useToast', () => ({ toast: toastApi }))

import { applyTheme, normalizeTheme, setTheme, theme } from './theme'

const baseSettings = {
  version: 3,
  language: 'zh-CN',
  codeFont: { family: 'JetBrains Mono', size: 13, lineHeight: 1.4 },
  showSessionEntry: true,
  showAuthzEntry: false,
  repeaterAutoJump: false,
  onboardingCompleted: false,
  startupSound: { enabled: true, preset: 'moyeBell' },
  theme: 'light',
  toolbarAlignment: 'center',
  syntaxHighlight: true
}

describe('stores/theme', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    applyTheme('light')
    api.getUiSettings.mockResolvedValue({ ...baseSettings })
    api.saveUiSettings.mockImplementation(async (value) => value)
  })

  it('normalizes unknown values to light', () => {
    expect(normalizeTheme('dark')).toBe('dark')
    expect(normalizeTheme('Dark')).toBe('light')
    expect(normalizeTheme(undefined)).toBe('light')
  })

  it('applyTheme sets document attribute and localStorage hint without IPC', () => {
    applyTheme('dark')
    expect(theme.value).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('dingdong.theme-hint.v1')).toBe('dark')
    expect(api.saveUiSettings).not.toHaveBeenCalled()
  })

  it('setTheme persists the whole settings with patched theme', async () => {
    await setTheme('dark')
    expect(api.saveUiSettings).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }))
    expect(theme.value).toBe('dark')
    expect(toastApi.error).not.toHaveBeenCalled()
  })

  it('setTheme is a no-op when the mode is unchanged', async () => {
    await setTheme('light')
    expect(api.getUiSettings).not.toHaveBeenCalled()
    expect(api.saveUiSettings).not.toHaveBeenCalled()
  })

  it('setTheme reverts and toasts on persist failure', async () => {
    api.saveUiSettings.mockRejectedValue(new Error('io'))
    await setTheme('dark')
    expect(theme.value).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(toastApi.error).toHaveBeenCalledWith('layout.theme.saveFailed')
  })
})
