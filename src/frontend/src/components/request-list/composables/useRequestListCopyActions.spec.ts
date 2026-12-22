// @vitest-environment happy-dom

import { computed } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RequestItem } from '@/services/api'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}))
vi.mock('@/utils/httpRawFormatter', () => ({
  copyHttpRawToClipboard: vi.fn(),
  downloadHttpRaw: vi.fn()
}))

import { useRequestListCopyActions } from './useRequestListCopyActions'

const writeText = vi.hoisted(() => vi.fn(async (_text: string) => {}))

function request(overrides: Partial<RequestItem>): RequestItem {
  return { method: 'GET', url: '', ...overrides } as RequestItem
}

describe('useRequestListCopyActions URL copies', () => {
  beforeEach(() => {
    writeText.mockClear()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
  })

  it('copyUrl keeps the scheme of an absolute request url', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    await copyUrl(request({ url: 'http://test.com/test.html' }))
    expect(writeText).toHaveBeenCalledWith('http://test.com/test.html')
  })

  it('copyUrl derives https from isTLS when only host and path are present', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    const item = request({ path: '/api?x=1', host: 'example.com', isTLS: true })
    await copyUrl(item)
    expect(writeText).toHaveBeenCalledWith('https://example.com/api?x=1')
  })

  it('copyUrl derives http for plaintext requests and keeps the Host header port', async () => {
    const { copyUrl } = useRequestListCopyActions(computed(() => []))
    await copyUrl(request({ path: '/api', host: 'example.com', isTLS: false }))
    expect(writeText).toHaveBeenLastCalledWith('http://example.com/api')

    await copyUrl(request({ path: '/a', headers: { Host: 'example.com:8080' }, isTLS: true }))
    expect(writeText).toHaveBeenLastCalledWith('https://example.com:8080/a')
  })

  it('copyCurl uses the absolute url with scheme', async () => {
    const { copyCurl } = useRequestListCopyActions(computed(() => []))
    const item = request({ method: 'POST', path: '/submit', host: 'test.com', isTLS: true })
    await copyCurl(item)
    expect(writeText).toHaveBeenCalledWith('curl -X POST "https://test.com/submit"')
  })
})
