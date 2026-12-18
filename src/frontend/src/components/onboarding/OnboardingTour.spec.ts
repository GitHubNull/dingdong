// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

import OnboardingTour from './OnboardingTour.vue'
import { navigationStore } from '@/stores/navigation'
import { onboardingStore } from '@/stores/onboarding'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('@/i18n', () => ({
  i18n: { global: { t: (key: string) => key } }
}))

const api = vi.hoisted(() => ({
  getUiSettings: vi.fn(),
  saveUiSettings: vi.fn()
}))
const toastApi = vi.hoisted(() => ({ warning: vi.fn() }))
vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: api }))
vi.mock('@/composables/useToast', () => ({ toast: toastApi }))
vi.mock('@/stores/proxy', () => ({
  proxyStore: { running: { value: false } }
}))
vi.mock('@/stores/requests', () => ({
  requestsStore: { requests: { value: [] } }
}))

function targetRect(): DOMRect {
  return {
    x: 100,
    y: 80,
    top: 80,
    left: 100,
    width: 120,
    height: 40,
    right: 220,
    bottom: 120,
    toJSON: () => ({})
  } as DOMRect
}

async function mountTour() {
  const wrapper = mount(OnboardingTour, {
    attachTo: document.body,
    global: { stubs: { teleport: true, transition: true } }
  })
  await flushPromises()
  return wrapper
}

describe('OnboardingTour', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.clearAllMocks()
    onboardingStore.resetForTests()
    navigationStore.setModuleGuard(null)
    navigationStore.currentMenu.value = 'proxy'
    navigationStore.activePluginTab.value = ''
    navigationStore.activeProxyTab.value = 'http-history'
    navigationStore.requestedSetting.value = null
    api.getUiSettings.mockResolvedValue({ onboardingCompleted: false })
    api.saveUiSettings.mockImplementation(async (value) => value)
    HTMLElement.prototype.scrollIntoView = vi.fn()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(performance.now())
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    onboardingStore.resetForTests()
    vi.restoreAllMocks()
  })

  it('renders the welcome card and starts the guided steps', async () => {
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()
    const wrapper = await mountTour()

    expect(wrapper.get('.tour-card__title').text()).toBe('help.onboarding.steps.welcome.title')
    const startButton = wrapper.findAll('button').find((button) => button.text() === 'help.onboarding.start')
    await startButton!.trigger('click')

    expect(onboardingStore.stepIndex.value).toBe(1)
    expect(navigationStore.currentMenu.value).toBe('proxy')
    wrapper.unmount()
  })

  it('highlights the visible target and exposes the empty-state copy', async () => {
    const target = document.createElement('button')
    target.dataset.tour = 'proxy-toggle'
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(targetRect())
    document.body.appendChild(target)
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()
    onboardingStore.next()
    const wrapper = await mountTour()

    expect(wrapper.findAll('.tour-mask')).toHaveLength(4)
    expect(wrapper.get('.tour-ring')).toBeTruthy()
    expect(wrapper.get('.tour-card__body').text()).toBe('help.onboarding.steps.proxy.body')
    wrapper.unmount()
  })

  it('falls back to a centered card when the target is unavailable', async () => {
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()
    onboardingStore.next()
    const wrapper = await mountTour()

    expect(wrapper.find('.tour-mask--full').exists()).toBe(true)
    expect(wrapper.get('.tour-card__missing').text()).toBe('help.onboarding.targetMissing')
    wrapper.unmount()
  })

  it('skips through Escape and persists completion', async () => {
    onboardingStore.configure(false)
    onboardingStore.maybeAutoStart()
    const wrapper = await mountTour()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(api.saveUiSettings).toHaveBeenCalledWith({ onboardingCompleted: true })
    expect(onboardingStore.active.value).toBe(false)
    wrapper.unmount()
  })

  it('ignores Escape without blocking other handlers when inactive', async () => {
    onboardingStore.configure(false)
    const wrapper = await mountTour()
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    window.dispatchEvent(event)
    await flushPromises()

    expect(event.defaultPrevented).toBe(false)
    expect(api.saveUiSettings).not.toHaveBeenCalled()
    expect(onboardingStore.active.value).toBe(false)
    wrapper.unmount()
  })
})
