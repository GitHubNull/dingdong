// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import HttpRenderView from './HttpRenderView.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}|${JSON.stringify(params)}` : key
  })
}))

vi.mock('@/i18n', () => ({
  i18n: {
    global: {
      t: (key: string) => key
    }
  }
}))

vi.mock('@/composables/useMessageTransfer', () => ({
  useMessageTransfer: () => ({ downloadText: vi.fn() })
}))

vi.mock('@/components/ui/icon/ddCompatIcons', () => {
  const stub = { template: '<i />' }
  const names = [
    'DdCode',
    'DdCopy',
    'DdDownload',
    'DdExternalLink',
    'DdEye',
    'DdFilePdf',
    'DdListOrdered',
    'DdMinus',
    'DdMusic',
    'DdPlus',
    'DdRefresh',
    'DdTextWrap',
    'DdWarning'
  ]
  return Object.fromEntries(names.map((name) => [name, stub]))
})

vi.mock('dingdong-ui/components/basic/GButton.vue', () => ({
  default: { template: '<button type="button"><slot /></button>' }
}))

const SCRIPT_ONLY_HTML =
  '<!doctype html><html lang="zh-CN"><head><title>正在重定向</title>' +
  '<script>window.$Config = {}</script>' +
  '<script src="https://example.com/app.js"></script>' +
  '</head><body style="display: none"></body></html>'

describe('HttpRenderView', () => {
  it('shows notice with removed script count in preview mode', () => {
    const wrapper = mount(HttpRenderView, {
      props: {
        content: '',
        rawBody: SCRIPT_ONLY_HTML,
        contentType: 'text/html; charset=utf-8'
      }
    })

    const notice = wrapper.find('.render-notice')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('request.viewer.scriptsRemovedNotice')
    expect(notice.text()).toContain('"count":2')
    const iframe = wrapper.find('iframe.preview-frame')
    expect(iframe.exists()).toBe(true)
    expect(iframe.attributes('srcdoc')).not.toContain('<script')
  })

  it('hides notice when no scripts were stripped', () => {
    const wrapper = mount(HttpRenderView, {
      props: {
        content: '',
        rawBody: '<!doctype html><html><head><title>正常页面</title></head><body>正文</body></html>',
        contentType: 'text/html; charset=utf-8'
      }
    })

    expect(wrapper.find('.render-notice').exists()).toBe(false)
    expect(wrapper.find('iframe.preview-frame').exists()).toBe(true)
  })
})
