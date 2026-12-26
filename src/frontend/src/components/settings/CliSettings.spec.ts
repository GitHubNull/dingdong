// @vitest-environment happy-dom

import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

import type { CliSettingsView } from '@/services/api/cliTypes'
import CliSettings from './CliSettings.vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

const api = vi.hoisted(() => ({
  getCliSettings: vi.fn(),
  saveCliSettings: vi.fn(),
  generateCliToken: vi.fn(),
  getCliToken: vi.fn()
}))
const toastApi = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn()
}))
const writeText = vi.fn()

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: api }))
vi.mock('@/composables/useToast', () => ({ toast: toastApi }))

function makeView(
  overrides: Partial<Omit<CliSettingsView, 'runtime'>> & {
    runtime?: Partial<CliSettingsView['runtime']>
  } = {}
): CliSettingsView {
  const base: CliSettingsView = {
    enabled: true,
    listenHost: '127.0.0.1',
    listenPort: 1421,
    remoteEnabled: false,
    tokenSet: false,
    tokenMasked: '',
    runtime: {
      running: true,
      boundAddr: '127.0.0.1:1421',
      error: null,
      enabled: true,
      enabledSource: 'default',
      effectiveHost: '127.0.0.1',
      effectivePort: 1421,
      remoteEnabled: false,
      buildProfile: 'dev',
      envOverride: false
    }
  }
  return {
    ...base,
    ...overrides,
    runtime: overrides.runtime ? { ...base.runtime, ...overrides.runtime } : base.runtime
  }
}

async function mountPage(): Promise<VueWrapper> {
  const wrapper = mount(CliSettings, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

function buttonByText(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find((item) => item.text() === text)
  expect(button, `button ${text}`).toBeTruthy()
  return button!
}

function switches(wrapper: VueWrapper) {
  return wrapper.findAll('input[type="checkbox"]')
}

describe('CliSettings', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.clearAllMocks()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    api.getCliSettings.mockResolvedValue(makeView())
    api.saveCliSettings.mockImplementation(async (input) =>
      makeView({
        ...input,
        tokenSet: true,
        tokenMasked: 'abcd…wxyz',
        runtime: {
          ...makeView().runtime,
          boundAddr: `${input.listenHost}:${input.listenPort}`
        }
      })
    )
    api.generateCliToken.mockResolvedValue({
      token: 'new-secret-token-123456',
      settings: makeView({ tokenSet: true, tokenMasked: 'new-…3456' })
    })
    api.getCliToken.mockResolvedValue('full-remote-token-123456')
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('loads and displays runtime status, address, build/source hints and token state', async () => {
    const wrapper = await mountPage()
    expect(api.getCliSettings).toHaveBeenCalledTimes(1)
    const text = wrapper.text()
    expect(text).toContain('settings.cliPage.running')
    expect(text).toContain('127.0.0.1:1421')
    expect(text).toContain('settings.cliPage.buildDevHint')
    expect(text).toContain('settings.cliPage.sourceDefault')
    expect(text).toContain('settings.cliPage.tokenUnset')
    expect(buttonByText(wrapper, 'settings.cliPage.copyToken').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('shows failure status, error message, release hint, env source and override warning', async () => {
    api.getCliSettings.mockResolvedValue(
      makeView({
        runtime: {
          running: false,
          boundAddr: null,
          error: '端口 1421 已被占用',
          enabledSource: 'env',
          effectiveHost: '0.0.0.0',
          effectivePort: 1422,
          buildProfile: 'release',
          envOverride: true,
          enabled: false
        }
      })
    )
    const wrapper = await mountPage()
    const text = wrapper.text()
    expect(text).toContain('settings.cliPage.startFailed')
    expect(text).toContain('端口 1421 已被占用')
    expect(text).toContain('0.0.0.0:1422')
    expect(text).toContain('settings.cliPage.buildReleaseHint')
    expect(text).toContain('settings.cliPage.sourceEnv')
    expect(text).toContain('settings.cliPage.envOverrideHint')
    wrapper.unmount()
  })

  it('blocks enabling remote access without a token and explains why', async () => {
    const wrapper = await mountPage()
    const remoteSwitch = switches(wrapper)[1]
    await remoteSwitch.setValue(true)
    await nextTick()
    expect(toastApi.error).toHaveBeenCalledWith('settings.cliPage.remoteTokenRequired')
    expect(wrapper.text()).toContain('settings.cliPage.remoteTokenRequired')
    expect((remoteSwitch.element as HTMLInputElement).checked).toBe(false)
    // 远程开关未被置真，草稿未变，保存按钮保持禁用
    expect(buttonByText(wrapper, 'settings.scope.save').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('saves draft settings without token fields, reports success and keeps reset working', async () => {
    api.getCliSettings.mockResolvedValue(makeView({ tokenSet: true, tokenMasked: 'abcd…wxyz' }))
    const wrapper = await mountPage()
    const hostInput = wrapper.find('input.g-input')
    const portInput = wrapper.find('input[type="number"]')

    // 撤销草稿
    await hostInput.setValue('10.0.0.2')
    expect(buttonByText(wrapper, 'settings.scope.undo').attributes('disabled')).toBeUndefined()
    await buttonByText(wrapper, 'settings.scope.undo').trigger('click')
    expect((hostInput.element as HTMLInputElement).value).toBe('127.0.0.1')
    expect(buttonByText(wrapper, 'settings.scope.undo').attributes('disabled')).toBeDefined()

    await switches(wrapper)[0].setValue(false)
    await hostInput.setValue('0.0.0.0')
    await portInput.setValue('1500')
    await portInput.trigger('change')
    await switches(wrapper)[1].setValue(true)
    expect(buttonByText(wrapper, 'settings.scope.save').attributes('disabled')).toBeUndefined()

    await buttonByText(wrapper, 'settings.scope.save').trigger('click')
    await flushPromises()

    expect(api.saveCliSettings).toHaveBeenCalledWith({
      enabled: false,
      listenHost: '0.0.0.0',
      listenPort: 1500,
      remoteEnabled: true
    })
    expect(toastApi.success).toHaveBeenCalledWith('settings.page.saved')
    expect(buttonByText(wrapper, 'settings.scope.save').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('0.0.0.0:1500')
    wrapper.unmount()
  })

  it('shows backend save error and preserves the draft', async () => {
    api.getCliSettings.mockResolvedValue(makeView({ tokenSet: true, tokenMasked: 'abcd…wxyz' }))
    api.saveCliSettings.mockRejectedValue(new Error('CLI 监听端口必须在 1-65535 之间'))
    const wrapper = await mountPage()
    const hostInput = wrapper.find('input.g-input')
    await hostInput.setValue('0.0.0.0')
    await buttonByText(wrapper, 'settings.scope.save').trigger('click')
    await flushPromises()

    expect(api.saveCliSettings).toHaveBeenCalled()
    expect(toastApi.error).toHaveBeenCalledWith('settings.page.saveFailed')
    expect((hostInput.element as HTMLInputElement).value).toBe('0.0.0.0')
    expect(buttonByText(wrapper, 'settings.scope.save').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('loads the plaintext token and copies it to the clipboard', async () => {
    api.getCliSettings.mockResolvedValue(
      makeView({ tokenSet: true, tokenMasked: 'abcd…wxyz' })
    )
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('abcd…wxyz')
    await buttonByText(wrapper, 'settings.cliPage.copyToken').trigger('click')
    await flushPromises()

    expect(api.getCliToken).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith('full-remote-token-123456')
    expect(toastApi.success).toHaveBeenCalledWith('settings.cliPage.tokenCopied')
    wrapper.unmount()
  })

  it('confirms before rotating the token, shows the new token once and refreshes the view', async () => {
    const wrapper = await mountPage()
    await buttonByText(wrapper, 'settings.cliPage.generateToken').trigger('click')
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve))
    const confirmButton = document.body.querySelector(
      '.g-confirm__button--confirm'
    ) as HTMLButtonElement | null
    expect(confirmButton).toBeTruthy()
    confirmButton!.click()
    await flushPromises()

    expect(api.generateCliToken).toHaveBeenCalledTimes(1)
    expect(toastApi.success).toHaveBeenCalledWith('settings.cliPage.tokenGenerated')
    expect(wrapper.text()).toContain('new-secret-token-123456')
    expect(wrapper.text()).toContain('new-…3456')
    expect(buttonByText(wrapper, 'settings.cliPage.resetToken')).toBeTruthy()

    await wrapper.find('.new-token button').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('new-secret-token-123456')
    wrapper.unmount()
  })

  it('reports load failures via toast', async () => {
    api.getCliSettings.mockRejectedValue(new Error('boom'))
    const wrapper = await mountPage()
    expect(toastApi.error).toHaveBeenCalledWith('settings.page.loadFailed')
    expect(wrapper.find('.card').exists()).toBe(false)
    wrapper.unmount()
  })
})
