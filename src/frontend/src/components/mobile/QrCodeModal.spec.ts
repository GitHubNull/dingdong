// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  getProxyQrPayload: vi.fn(),
  regenerateMobileNickname: vi.fn(),
  mobileAdbInstallCa: vi.fn()
}))

const panelMounts = vi.hoisted(() => ({ count: 0 }))

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return { useI18n: () => ({ t }) }
})
vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,stub') }
}))
vi.mock('@/services/api', () => ({ ipcApiService: mocks }))
vi.mock('@/stores/proxy', () => ({
  proxyStore: { firewall: { value: null }, refreshFirewall: vi.fn(), toggle: vi.fn() }
}))
vi.mock('@/composables/useToast', () => ({
  toast: { error: vi.fn(), success: vi.fn() }
}))
vi.mock('@/composables/useQrExport', () => ({
  useQrExport: () => ({ exporting: false, exportQr: vi.fn() })
}))
vi.mock('@/components/ui/icon/ddCompatIcons', () => ({
  DdMobileQr: { name: 'DdMobileQr', template: '<span />' },
  DdCheckCircle: { name: 'DdCheckCircle', template: '<span />' }
}))
vi.mock('dingdong-ui/components/feedback/GModal.vue', () => ({
  default: {
    props: ['modelValue', 'title'],
    template: '<div v-if="modelValue" class="modal-stub"><slot /><slot name="footer" /></div>'
  }
}))
vi.mock('./QrIdentityBar.vue', () => ({
  default: { name: 'QrIdentityBar', template: '<div class="identity-stub" />' }
}))
vi.mock('./QrDetails.vue', () => ({
  default: { name: 'QrDetails', template: '<div class="details-stub" />' }
}))
vi.mock('./QrAdbPanel.vue', () => ({
  default: { name: 'QrAdbPanel', template: '<div class="adb-stub" />' }
}))
vi.mock('./QrExportCard.vue', () => ({
  default: { name: 'QrExportCard', template: '<div class="export-card" />' }
}))
vi.mock('./QrPairingPanel.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'QrPairingPanel',
      setup() {
        panelMounts.count++
        return () => h('div', { class: 'pairing-stub' })
      }
    })
  }
})

import QrCodeModal from './QrCodeModal.vue'

const payload = {
  url: 'dingdong-proxy://v1/connect?h=192.168.1.5&p=8888&fp=AA',
  ips: ['192.168.1.5'],
  port: 8888,
  running: true,
  caUrl: 'http://192.168.1.5:17890/ca.crt',
  caPort: 17890,
  fp: 'AA',
  nickname: '月见',
  hostname: 'dev-box',
  style: 'elegant',
  links: [{ ip: '192.168.1.5', url: 'dingdong-proxy://v1/connect?h=192.168.1.5&p=8888&fp=AA' }]
}

describe('QrCodeModal pairing tab', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.getProxyQrPayload.mockReset().mockResolvedValue(payload)
    panelMounts.count = 0
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('20s keepalive refresh does not unmount pairing panel or rotate code', async () => {
    const wrapper = mount(QrCodeModal, { props: { modelValue: true } })
    await flushPromises()
    expect(mocks.getProxyQrPayload).toHaveBeenCalledTimes(1)

    const pairTab = wrapper
      .findAll('button')
      .find((button) => button.text().includes('mobile.qr.tabPair'))
    expect(pairTab).toBeTruthy()
    await pairTab!.trigger('click')
    await flushPromises()
    expect(panelMounts.count).toBe(1)
    expect(wrapper.find('.pairing-stub').exists()).toBe(true)

    await vi.advanceTimersByTimeAsync(20_000)
    await flushPromises()

    expect(mocks.getProxyQrPayload).toHaveBeenCalledTimes(2)
    expect(panelMounts.count).toBe(1)
    expect(wrapper.find('.pairing-stub').exists()).toBe(true)
    wrapper.unmount()
  })
})
