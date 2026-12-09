// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useI18n } from 'vue-i18n'

import LegalDocDialog from './LegalDocDialog.vue'
import LegalInlines from './LegalInlines.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', async () => {
  const { ref } = await import('vue')
  const locale = ref('zh-CN')
  return {
    useI18n: () => ({
      t: (key: string) => key,
      locale
    })
  }
})

const mocks = vi.hoisted(() => ({
  openUrl: vi.fn(),
  toastError: vi.fn()
}))

vi.mock('@/services/api', () => ({
  ipcApiService: { openUrl: mocks.openUrl }
}))

vi.mock('@/composables/useToast', () => ({
  useToast: () => ({ error: mocks.toastError })
}))

function mountDialog(doc: 'license' | 'disclaimer' = 'license') {
  return mount(LegalDocDialog, {
    attachTo: document.body,
    props: { modelValue: true, doc },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

describe('LegalDocDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useI18n().locale.value = 'zh-CN'
  })

  it('renders the full AGPL license text', () => {
    const wrapper = mountDialog('license')
    expect(wrapper.get('.legal-doc__license').text()).toContain(
      'GNU AFFERO GENERAL PUBLIC LICENSE'
    )
  })

  it('renders the Chinese disclaimer with structured blocks', () => {
    const wrapper = mountDialog('disclaimer')
    expect(wrapper.get('.legal-doc__h1').text()).toBe('法律免责声明')
    const headings = wrapper.findAll('.legal-doc__h2').map((node) => node.text())
    expect(headings).toContain('1. 用途限定')
    expect(wrapper.find('.legal-doc__quote').exists()).toBe(true)
    expect(wrapper.findAll('.legal-doc__list').length).toBeGreaterThan(0)
  })

  it('switches to the English disclaimer when the locale changes', async () => {
    const wrapper = mountDialog('disclaimer')
    useI18n().locale.value = 'en-US'
    await nextTick()
    expect(wrapper.get('.legal-doc__h1').text()).toBe('Legal Disclaimer')
    expect(wrapper.text()).toContain('Permitted Use')
  })

  it('renders internal file links as plain text instead of opening them', () => {
    const wrapper = mountDialog('disclaimer')
    const staticLinks = wrapper.findAll('.legal-inline-link--static')
    expect(staticLinks.length).toBeGreaterThan(0)
  })

  it('opens external links through the API service', async () => {
    mocks.openUrl.mockResolvedValue(undefined)
    const wrapper = mount(LegalInlines, {
      props: {
        inlines: [
          { type: 'text', text: '见 ' },
          { type: 'link', text: 'GNU', href: 'https://www.gnu.org/licenses/' }
        ]
      }
    })
    await wrapper.get('.legal-inline-link').trigger('click')
    await flushPromises()
    expect(mocks.openUrl).toHaveBeenCalledWith('https://www.gnu.org/licenses/')
    expect(mocks.toastError).not.toHaveBeenCalled()
  })
})
