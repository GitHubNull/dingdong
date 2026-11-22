// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    getInterceptConfig: vi.fn(),
    getInterceptStatus: vi.fn(),
    setInterceptConfig: vi.fn()
  }
}))

vi.mock('@/composables/useToast', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}))

import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import type { InterceptConfig } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { useInterceptSettings } from './useInterceptSettings'

const makeConfig = (): InterceptConfig => ({
  version: 2,
  request: {
    enabled: true,
    rules: [
      { id: 'r1', enabled: true, operator: 'and', matchType: 'url', relationship: 'matches', condition: 'example' }
    ]
  },
  response: { enabled: false, rules: [] },
  websocket: {
    interceptClientToServer: true,
    interceptServerToClient: true,
    onlyInScope: false
  },
  editing: {
    updateContentLengthOnRequest: true,
    updateContentLengthOnResponse: true
  },
  startup: 'disable' as const
})

const Harness = defineComponent({
  setup() {
    return { api: useInterceptSettings() }
  },
  render() {
    return h('div')
  }
})

type SettingsApi = ReturnType<typeof useInterceptSettings>

const mountHarness = async (): Promise<SettingsApi> => {
  const wrapper = mount(Harness, { global: { plugins: [i18n] } })
  await flushPromises()
  return (wrapper.vm as unknown as { api: SettingsApi }).api
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useInterceptSettings', () => {
  it('挂载时并行加载配置与总拦截状态', async () => {
    const config = makeConfig()
    vi.mocked(ipcApiService.getInterceptConfig).mockResolvedValue(config)
    vi.mocked(ipcApiService.getInterceptStatus).mockResolvedValue({ enabled: true })

    const api = await mountHarness()

    expect(ipcApiService.getInterceptConfig).toHaveBeenCalledTimes(1)
    expect(ipcApiService.getInterceptStatus).toHaveBeenCalledTimes(1)
    expect(api.config.value).toEqual(config)
    expect(api.interceptEnabled.value).toBe(true)
    expect(api.loading.value).toBe(false)
  })

  it('保存成功后更新本地配置并提示', async () => {
    const initial = makeConfig()
    const saved = {
      ...makeConfig(),
      request: { enabled: false, rules: [] }
    }
    vi.mocked(ipcApiService.getInterceptConfig).mockResolvedValue(initial)
    vi.mocked(ipcApiService.getInterceptStatus).mockResolvedValue({ enabled: false })
    vi.mocked(ipcApiService.setInterceptConfig).mockResolvedValue(saved)

    const api = await mountHarness()
    const ok = await api.save(saved)

    expect(ok).toBe(true)
    expect(ipcApiService.setInterceptConfig).toHaveBeenCalledWith(saved)
    expect(api.config.value.request.enabled).toBe(false)
    expect(api.saving.value).toBe(false)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('保存失败时返回 false 并提示错误（调试桥只读属预期）', async () => {
    vi.mocked(ipcApiService.getInterceptConfig).mockResolvedValue(makeConfig())
    vi.mocked(ipcApiService.getInterceptStatus).mockResolvedValue({ enabled: true })
    vi.mocked(ipcApiService.setInterceptConfig).mockRejectedValue(new Error('read-only bridge'))

    const api = await mountHarness()
    const ok = await api.save(makeConfig())

    expect(ok).toBe(false)
    expect(api.saving.value).toBe(false)
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(String(vi.mocked(toast.error).mock.calls[0]?.[0])).toContain('read-only bridge')
  })

  it('加载失败时提示错误并结束 loading', async () => {
    vi.mocked(ipcApiService.getInterceptConfig).mockRejectedValue(new Error('load failed'))
    vi.mocked(ipcApiService.getInterceptStatus).mockResolvedValue({ enabled: false })

    const api = await mountHarness()

    expect(api.loading.value).toBe(false)
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(String(vi.mocked(toast.error).mock.calls[0]?.[0])).toContain('load failed')
  })
})
