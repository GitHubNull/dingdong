// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { useHttpRenderData } from './useHttpRenderData'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('@/i18n', () => ({
  i18n: {
    global: {
      t: (key: string) => key
    }
  }
}))

const CHINESE_HTML =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>正在重定向</title></head>' +
  '<body><a href="/search?q=%E4%B8%AD%E6%96%87">搜索</a><p>正文 ► 列表</p></body></html>'

describe('useHttpRenderData', () => {
  it('keeps chinese html response body for render tab', () => {
    const data = useHttpRenderData({
      content: '',
      rawBody: CHINESE_HTML,
      contentType: 'text/html; charset=utf-8'
    })

    expect(data.isHtmlContent.value).toBe(true)
    expect(data.responseBody.value).toBe(CHINESE_HTML)
    expect(data.sanitizedContent.value).not.toContain('JavaScript/ASPX文件显示异常')
    expect(data.sanitizedContent.value).not.toContain('request.raw.jsAbnormalBlock')
    expect(data.sanitizedContent.value).toContain('%E4%B8%AD%E6%96%87')
    expect(data.sanitizedContent.value).toContain('正在重定向')
    expect(data.removedScriptCount.value).toBe(0)
  })

  it('counts stripped script blocks without dropping the body', () => {
    const html =
      '<!doctype html><html lang="zh-CN"><head><title>正在重定向</title>' +
      '<script type="text/javascript">window.$Config = {}</script>' +
      '<script src="https://example.com/app.js" integrity="x"></script>' +
      '</head><body style="display: none"></body></html>'
    const data = useHttpRenderData({
      content: '',
      rawBody: html,
      contentType: 'text/html; charset=utf-8'
    })

    expect(data.removedScriptCount.value).toBe(2)
    expect(data.sanitizedContent.value).not.toContain('<script')
    expect(data.responseBody.value).toBe(html)
  })

  it('does not count script tags in plain text content', () => {
    const text = '示例：<script>alert(1)</script>'
    const data = useHttpRenderData({
      content: '',
      rawBody: text,
      contentType: 'text/plain'
    })

    expect(data.removedScriptCount.value).toBe(0)
    expect(data.sanitizedContent.value).toContain('&lt;script&gt;')
  })
})
