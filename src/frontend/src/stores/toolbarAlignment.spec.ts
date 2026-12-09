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

import {
  applyToolbarAlignment,
  normalizeToolbarAlignment,
  setToolbarAlignment,
  toolbarAlignment
} from './toolbarAlignment'

const baseSettings = {
  version: 2,
  language: 'zh-CN',
  codeFont: { family: 'JetBrains Mono', size: 13, lineHeight: 1.4 },
  showSessionEntry: true,
  showAuthzEntry: false,
  repeaterAutoJump: false,
  onboardingCompleted: false,
  startupSound: { enabled: true, preset: 'moyeBell' },
  theme: 'light',
  toolbarAlignment: 'left'
}

describe('stores/toolbarAlignment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    applyToolbarAlignment('left')
    api.getUiSettings.mockResolvedValue({ ...baseSettings })
    api.saveUiSettings.mockImplementation(async (value) => value)
  })

  it('normalizes unknown values to left', () => {
    expect(normalizeToolbarAlignment('center')).toBe('center')
    expect(normalizeToolbarAlignment('right')).toBe('right')
    expect(normalizeToolbarAlignment('middle')).toBe('left')
    expect(normalizeToolbarAlignment(undefined)).toBe('left')
  })

  it('setToolbarAlignment persists the whole settings with patched alignment', async () => {
    await setToolbarAlignment('center')
    expect(api.saveUiSettings).toHaveBeenCalledWith(
      expect.objectContaining({ toolbarAlignment: 'center' })
    )
    expect(toolbarAlignment.value).toBe('center')
    expect(toastApi.error).not.toHaveBeenCalled()
  })

  it('setToolbarAlignment is a no-op when unchanged', async () => {
    await setToolbarAlignment('left')
    expect(api.getUiSettings).not.toHaveBeenCalled()
    expect(api.saveUiSettings).not.toHaveBeenCalled()
  })

  it('setToolbarAlignment reverts and toasts on persist failure', async () => {
    api.saveUiSettings.mockRejectedValue(new Error('io'))
    await setToolbarAlignment('right')
    expect(toolbarAlignment.value).toBe('left')
    expect(toastApi.error).toHaveBeenCalledWith('layout.toolbarAlign.saveFailed')
  })
})
