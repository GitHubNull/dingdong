// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  startMobilePairing: vi.fn(),
  getMobilePairingStatus: vi.fn(),
  stopMobilePairing: vi.fn()
}))

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return { useI18n: () => ({ t }) }
})
vi.mock('@/services/api', () => ({ ipcApiService: mocks }))
vi.mock('@/components/ui/icon/ddCompatIcons', () => ({
  DdCheckCircle: { name: 'DdCheckCircle', template: '<span class="check" />' }
}))

import QrPairingPanel from './QrPairingPanel.vue'

function status(overrides: Record<string, unknown> = {}) {
  return {
    state: 'advertising',
    active: true,
    code: '012345',
    port: 54321,
    expiresAt: 1790000000000,
    remainingSec: 65,
    remainingAttempts: 4,
    failures: 1,
    pairedDevice: null,
    pairedAt: null,
    hostname: 'dev-box',
    nickname: '月见',
    proxyPort: 8888,
    ...overrides
  }
}

describe('QrPairingPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.startMobilePairing.mockReset()
    mocks.getMobilePairingStatus.mockReset()
    mocks.stopMobilePairing.mockReset()
    mocks.stopMobilePairing.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts pairing, shows grouped code/countdown and polls to paired state', async () => {
    mocks.startMobilePairing.mockResolvedValue({
      code: '012345',
      port: 54321,
      expiresAt: 1790000000000,
      ttlSec: 120,
      hostname: 'dev-box',
      nickname: '月见'
    })
    mocks.getMobilePairingStatus.mockResolvedValue(status())

    const wrapper = mount(QrPairingPanel)
    await flushPromises()

    expect(mocks.startMobilePairing).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('.qr-pair__code-group').map((el) => el.text())).toEqual(['012', '345'])
    expect(wrapper.find('.qr-pair__timer').text()).toBe('01:05')
    expect(wrapper.text()).toContain('mobile.qr.pairAttempts')
    expect(wrapper.text()).toContain('"remaining":4')

    mocks.getMobilePairingStatus.mockResolvedValue(
      status({ state: 'paired', active: false, pairedDevice: 'Pixel 4', remainingSec: 60 })
    )
    await vi.advanceTimersByTimeAsync(1000)
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.qr.pairPaired')
    expect(wrapper.text()).toContain('Pixel 4')

    wrapper.unmount()
    expect(mocks.stopMobilePairing).toHaveBeenCalledTimes(1)
  })

  it('shows expired state and regenerates on click', async () => {
    mocks.startMobilePairing.mockResolvedValue({
      code: '999000',
      port: 54321,
      expiresAt: 1790000000000,
      ttlSec: 120,
      hostname: 'dev-box',
      nickname: '月见'
    })
    mocks.getMobilePairingStatus.mockResolvedValue(
      status({ state: 'expired', active: false, remainingSec: 0 })
    )

    const wrapper = mount(QrPairingPanel)
    await flushPromises()
    expect(wrapper.text()).toContain('mobile.qr.pairExpired')

    await wrapper.find('.qr-pair__btn--primary').trigger('click')
    await flushPromises()
    expect(mocks.startMobilePairing).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
