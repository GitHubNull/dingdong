// @vitest-environment happy-dom

import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

import DisplaySettings from './DisplaySettings.vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('@/i18n', () => ({ setLocale: vi.fn() }))

const api = vi.hoisted(() => ({
  getUiSettings: vi.fn(),
  saveUiSettings: vi.fn()
}))
const sound = vi.hoisted(() => ({
  configure: vi.fn(),
  preview: vi.fn()
}))
const animation = vi.hoisted(() => ({
  configure: vi.fn(),
  preview: vi.fn(),
  previewCompleteSound: vi.fn()
}))
const toastApi = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn()
}))
const manualActivationMock = vi.hoisted(() => ({
  mode: { value: 'multi' as string },
  loaded: { value: true },
  projectOverride: { value: false },
  load: vi.fn(async () => {}),
  save: vi.fn(async () => 0)
}))

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: api }))
vi.mock('@/stores/startupSound', () => ({ startupSoundStore: sound }))
vi.mock('@/stores/startupAnimation', () => ({ startupAnimationStore: animation }))
vi.mock('@/composables/useToast', () => ({ toast: toastApi }))
vi.mock('./ui/useManualActivationSettings', () => ({
  useManualActivationSettings: () => manualActivationMock
}))

const settings = {
  version: 4,
  language: 'zh-CN',
  codeFont: { family: 'JetBrains Mono', size: 13, lineHeight: 1.4 },
  showSessionEntry: true,
  showAuthzEntry: false,
  repeaterAutoJump: false,
  onboardingCompleted: false,
  startupSound: { enabled: false, preset: 'moyeBell' },
  startupAnimation: { enabled: true, style: 'modern' },
  theme: 'light',
  toolbarAlignment: 'center',
  syntaxHighlight: true,
  methodHighlight: true,
  statusCodeHighlight: true,
  trafficMonitor: { enabled: true, intervalMs: 5000 },
  nativeContextMenu: false
}

async function mountPage() {
  const wrapper = mount(DisplaySettings, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

function selectTrigger(wrapper: VueWrapper<any>, index: number) {
  const triggers = wrapper.findAll('.g-select')
  expect(triggers.length).toBeGreaterThan(index)
  return triggers[index]
}

function selectLabel(wrapper: VueWrapper<any>, index: number): string {
  return selectTrigger(wrapper, index).get('.g-select__value').text()
}

async function pickOption(wrapper: VueWrapper<any>, index: number, label: string): Promise<void> {
  await selectTrigger(wrapper, index).trigger('click')
  await nextTick()
  const options = Array.from(document.body.querySelectorAll('.g-select__option')) as HTMLElement[]
  const match = options.find(el => el.textContent?.trim() === label)
  expect(match, `option ${label}`).toBeTruthy()
  match!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await nextTick()
}

describe('DisplaySettings startup sound', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    api.getUiSettings.mockResolvedValue(settings)
    api.saveUiSettings.mockImplementation(async (value) => value)
    sound.preview.mockResolvedValue(undefined)
    animation.previewCompleteSound.mockResolvedValue(undefined)
    manualActivationMock.mode.value = 'multi'
    manualActivationMock.loaded.value = true
    manualActivationMock.save.mockResolvedValue(0)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('手动流水线区块：修改激活模式后随页面保存写入共享配置，未修改不重复写', async () => {
    const wrapper = await mountPage()
    expect(selectLabel(wrapper, 6)).toBe('pipeline.manual.mode.multi')

    const saveButton = () =>
      wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')!

    // 未修改：保存界面设置后不再写 pipeline 配置
    await pickOption(wrapper, 0, 'settings.ui.enUS')
    await saveButton().trigger('click')
    await flushPromises()
    expect(api.saveUiSettings).toHaveBeenCalled()
    expect(manualActivationMock.save).not.toHaveBeenCalled()

    // 改为互斥激活：随页面保存写入共享配置
    await pickOption(wrapper, 6, 'pipeline.manual.mode.exclusive')
    await saveButton().trigger('click')
    await flushPromises()
    expect(manualActivationMock.save).toHaveBeenCalledWith('exclusive')
    wrapper.unmount()
  })

  it('enforces mutual exclusion between startup animation and startup sound and saves both', async () => {
    const wrapper = await mountPage()
    expect(selectLabel(wrapper, 3)).toBe('settings.ui.startupAnimationStyleModern')
    expect(selectLabel(wrapper, 4)).toBe('settings.ui.startupSoundMoyeBell')
    expect(selectTrigger(wrapper, 4).attributes('disabled')).toBeDefined()

    // 切换启动动画风格并预览
    await pickOption(wrapper, 3, 'settings.ui.startupAnimationStylePlayful')
    const previewAnimBtn = wrapper.findAll('button').find((b) => b.text() === 'settings.ui.previewStartupAnimation')
    await previewAnimBtn!.trigger('click')
    expect(animation.preview).toHaveBeenCalledWith('playful')

    const previewChimeBtn = wrapper.findAll('button').find((b) => b.text() === 'settings.ui.previewStartupCompleteSound')
    await previewChimeBtn!.trigger('click')
    await flushPromises()
    expect(animation.previewCompleteSound).toHaveBeenCalledWith('playful')

    // 开启启动提示音：自动关闭启动动画（互斥）
    const switches = wrapper.findAll('input[type="checkbox"]')
    const animSwitch = switches[6]
    const soundSwitch = switches[7]
    expect((animSwitch.element as HTMLInputElement).checked).toBe(true)
    expect((soundSwitch.element as HTMLInputElement).checked).toBe(false)

    await soundSwitch.setValue(true)
    expect((soundSwitch.element as HTMLInputElement).checked).toBe(true)
    expect((animSwitch.element as HTMLInputElement).checked).toBe(false)
    expect(selectTrigger(wrapper, 3).attributes('disabled')).toBeDefined()
    expect(selectTrigger(wrapper, 4).attributes('disabled')).toBeUndefined()

    await pickOption(wrapper, 4, 'settings.ui.startupSoundNightChime')
    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')
    await saveButton!.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenCalledWith(expect.objectContaining({
      startupAnimation: { enabled: false, style: 'playful' },
      startupSound: { enabled: true, preset: 'nightChime' }
    }))
    expect(animation.configure).toHaveBeenLastCalledWith({ enabled: false, style: 'playful' })
    expect(sound.configure).toHaveBeenLastCalledWith({ enabled: true, preset: 'nightChime' })
    wrapper.unmount()
  })

  it('previews the draft preset even when automatic playback is disabled', async () => {
    const wrapper = await mountPage()
    const switches = wrapper.findAll('input[type="checkbox"]')
    await switches[7].setValue(true)
    await pickOption(wrapper, 4, 'settings.ui.startupSoundClearDingdong')
    await switches[7].setValue(false)
    const previewButton = wrapper.findAll('button').find((button) => button.text() === 'settings.ui.previewStartupSound')

    await previewButton!.trigger('click')
    await flushPromises()

    expect(sound.preview).toHaveBeenCalledWith('clearDingdong')
    expect(api.saveUiSettings).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows a localized failure when preview cannot start', async () => {
    sound.preview.mockRejectedValue(new Error('no audio'))
    animation.previewCompleteSound.mockRejectedValue(new Error('no audio'))
    const wrapper = await mountPage()
    const previewButton = wrapper.findAll('button').find((button) => button.text() === 'settings.ui.previewStartupSound')
    const chimeButton = wrapper.findAll('button').find((button) => button.text() === 'settings.ui.previewStartupCompleteSound')

    await previewButton!.trigger('click')
    await chimeButton!.trigger('click')
    await flushPromises()

    expect(toastApi.error).toHaveBeenCalledWith('settings.ui.previewStartupSoundFailed')
    expect(toastApi.error).toHaveBeenCalledWith('settings.ui.previewStartupCompleteSoundFailed')
    wrapper.unmount()
  })

  it('saves theme and toolbar alignment drafts and applies them at runtime', async () => {
    const wrapper = await mountPage()
    expect(selectLabel(wrapper, 1)).toBe('settings.ui.themeLight')
    expect(selectLabel(wrapper, 2)).toBe('settings.ui.toolbarAlignCenter')

    await pickOption(wrapper, 1, 'settings.ui.themeDark')
    await pickOption(wrapper, 2, 'settings.ui.toolbarAlignRight')
    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')
    await saveButton!.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenCalledWith(expect.objectContaining({
      theme: 'dark',
      toolbarAlignment: 'right'
    }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    wrapper.unmount()
  })

  it('saves method and status code highlight switches and applies them at runtime', async () => {
    const { methodHighlightEnabled, statusCodeHighlightEnabled, syntaxHighlightEnabled } = await import('@/stores/syntaxHighlight')
    const wrapper = await mountPage()
    const switches = wrapper.findAll('input[type="checkbox"]')
    expect((switches[4].element as HTMLInputElement).checked).toBe(true)
    expect((switches[5].element as HTMLInputElement).checked).toBe(true)

    await switches[4].setValue(false)
    await switches[5].setValue(false)
    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')
    expect(saveButton?.attributes('disabled')).toBeUndefined()
    await saveButton!.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenCalledWith(expect.objectContaining({
      syntaxHighlight: true,
      methodHighlight: false,
      statusCodeHighlight: false
    }))
    expect(syntaxHighlightEnabled.value).toBe(true)
    expect(methodHighlightEnabled.value).toBe(false)
    expect(statusCodeHighlightEnabled.value).toBe(false)
    methodHighlightEnabled.value = true
    statusCodeHighlightEnabled.value = true
    wrapper.unmount()
  })

  it('allows traffic monitor interval changes only via 0.5s steps within 1.5-15s', async () => {
    const { trafficMonitorEnabled, trafficMonitorIntervalMs } = await import('@/stores/trafficMonitor')
    const wrapper = await mountPage()
    const switches = wrapper.findAll('input[type="checkbox"]')
    const ecgSwitch = switches[switches.length - 2]
    const numberInput = wrapper.find('input[type="number"]')
    const upButton = wrapper.get('.g-number-input__control--up')
    const downButton = wrapper.get('.g-number-input__control--down')
    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')!

    expect((ecgSwitch.element as HTMLInputElement).checked).toBe(true)
    expect((numberInput.element as HTMLInputElement).value).toBe('5.0')
    expect(numberInput.attributes('disabled')).toBeUndefined()
    expect(numberInput.attributes('readonly')).toBeDefined()

    await numberInput.setValue('9.5')
    await numberInput.trigger('change')
    expect(Number((numberInput.element as HTMLInputElement).value)).toBe(5)
    expect(saveButton.attributes('disabled')).toBeDefined()

    for (let expected = 4.5; expected >= 1.5; expected -= 0.5) {
      await downButton.trigger('click')
      expect((numberInput.element as HTMLInputElement).value).toBe(expected.toFixed(1))
    }
    expect(downButton.attributes('disabled')).toBeDefined()

    await upButton.trigger('click')
    expect((numberInput.element as HTMLInputElement).value).toBe('2.0')
    await downButton.trigger('click')
    expect((numberInput.element as HTMLInputElement).value).toBe('1.5')

    await saveButton.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenLastCalledWith(expect.objectContaining({
      trafficMonitor: { enabled: true, intervalMs: 1500 }
    }))
    expect(trafficMonitorIntervalMs.value).toBe(1500)

    await ecgSwitch.setValue(false)
    await saveButton.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenLastCalledWith(expect.objectContaining({
      trafficMonitor: { enabled: false, intervalMs: 1500 }
    }))
    expect(numberInput.attributes('disabled')).toBeDefined()
    expect(upButton.attributes('disabled')).toBeDefined()
    expect(downButton.attributes('disabled')).toBeDefined()
    expect(trafficMonitorEnabled.value).toBe(false)

    trafficMonitorEnabled.value = true
    trafficMonitorIntervalMs.value = 5000
    wrapper.unmount()
  })

  it('saves the native context menu switch and applies it at runtime', async () => {
    const { nativeContextMenuEnabled, applyNativeContextMenu } = await import('@/stores/nativeContextMenu')
    const wrapper = await mountPage()
    const switches = wrapper.findAll('input[type="checkbox"]')
    const nativeSwitch = switches[switches.length - 1]
    expect((nativeSwitch.element as HTMLInputElement).checked).toBe(false)

    await nativeSwitch.setValue(true)
    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'settings.scope.save')
    expect(saveButton?.attributes('disabled')).toBeUndefined()
    await saveButton!.trigger('click')
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenCalledWith(expect.objectContaining({
      nativeContextMenu: true
    }))
    expect(nativeContextMenuEnabled.value).toBe(true)
    applyNativeContextMenu(false)
    wrapper.unmount()
  })
})
