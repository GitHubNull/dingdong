// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

import AboutDialog from './AboutDialog.vue'
import LegalDocDialog from './LegalDocDialog.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    locale: { value: 'zh-CN' }
  })
}))

const mocks = vi.hoisted(() => ({
  getAppVersion: vi.fn(),
  openUrl: vi.fn(),
  toastError: vi.fn()
}))

vi.mock('@/services/api', () => ({
  ipcApiService: {
    getAppVersion: mocks.getAppVersion,
    openUrl: mocks.openUrl
  }
}))

vi.mock('@/composables/useToast', () => ({
  useToast: () => ({ error: mocks.toastError })
}))

function mountDialog() {
  return mount(AboutDialog, {
    attachTo: document.body,
    props: { modelValue: false },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

describe('AboutDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the real version after opening', async () => {
    mocks.getAppVersion.mockResolvedValue('1.37.0')
    const wrapper = mountDialog()

    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    expect(wrapper.get('.about-dialog__version').text()).toBe(
      'help.about.version:{"version":"1.37.0"}'
    )
  })

  it('falls back to the unknown hint when the version is unavailable', async () => {
    mocks.getAppVersion.mockResolvedValue(null)
    const wrapper = mountDialog()

    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    expect(wrapper.get('.about-dialog__version').text()).toBe('help.about.versionUnknown')
  })

  it('opens the repository via ipcApiService.openUrl', async () => {
    mocks.getAppVersion.mockResolvedValue('1.37.0')
    mocks.openUrl.mockResolvedValue(undefined)
    const wrapper = mountDialog()
    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    await wrapper.get('.about-dialog__repo-link').trigger('click')
    expect(mocks.openUrl).toHaveBeenCalledWith('https://github.com/GitHubNull/dingdong')
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  it('toasts when opening the repository fails', async () => {
    mocks.getAppVersion.mockResolvedValue('1.37.0')
    mocks.openUrl.mockRejectedValue(new Error('no opener'))
    const wrapper = mountDialog()
    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    await wrapper.get('.about-dialog__repo-link').trigger('click')
    await flushPromises()
    expect(mocks.toastError).toHaveBeenCalledTimes(1)
  })

  it('opens the legal document dialog from the license and disclaimer sections', async () => {
    mocks.getAppVersion.mockResolvedValue('1.40.0')
    const wrapper = mountDialog()
    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    await wrapper.get('.about-dialog__doc-link--license').trigger('click')
    const dialog = wrapper.getComponent(LegalDocDialog)
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('doc')).toBe('license')

    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dialog.props('modelValue')).toBe(false)

    await wrapper.get('.about-dialog__doc-link--disclaimer').trigger('click')
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('doc')).toBe('disclaimer')
  })

  it('renders the app icon', async () => {
    mocks.getAppVersion.mockResolvedValue('1.37.0')
    const wrapper = mountDialog()
    await wrapper.setProps({ modelValue: true })
    const icon = wrapper.get('.about-dialog__icon')
    expect(icon.attributes('src')).toBeTruthy()
  })
})
