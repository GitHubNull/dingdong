import { describe, expect, it } from 'vitest'

import type { IntruderBaseRequest } from '@/services/api'
import {
  byteOffsets,
  parseTemplate,
  positionLabels,
  renderTemplate
} from './templateMarkers'

const baseRequest: IntruderBaseRequest = {
  method: 'POST',
  url: 'http://example.com/login?user=admin&role=user',
  headers: {
    Host: 'example.com',
    'Content-Type': 'application/x-www-form-urlencoded',
    Cookie: 'sid=abc123; theme=dark'
  },
  body: 'name=alice&age=30'
}

describe('renderTemplate / parseTemplate', () => {
  it('生成初始模板并可解析回结构化请求', () => {
    const text = renderTemplate(baseRequest)
    const parsed = parseTemplate(text)
    expect(parsed.errors).toEqual([])
    expect(parsed.request.method).toBe('POST')
    expect(parsed.request.url).toBe(baseRequest.url)
    expect(parsed.request.headers).toEqual(baseRequest.headers)
    expect(parsed.request.body).toBe(baseRequest.body)
    expect(parsed.positions).toEqual([])
  })

  it('初始模板将 Header 规范化为标准拼写与固定顺序', () => {
    const text = renderTemplate({
      method: 'GET',
      url: 'http://example.com/a?id=1',
      headers: { 'user-agent': 'curl/8.5.0', host: 'example.com', accept: '*/*' },
      body: ''
    })
    expect(text.split('\n').slice(0, 4)).toEqual([
      'GET http://example.com/a?id=1',
      'Host: example.com',
      'User-Agent: curl/8.5.0',
      'Accept: */*'
    ])
  })

  it('§ 对生成 raw 字节位置（多字节）', () => {
    const marked =
      'POST http://例子.com/login?user=§值§ HTTP/1.1\nHost: 例子.com\n\nname=alice'
    const parsed = parseTemplate(marked)
    expect(parsed.errors).toEqual([])
    expect(parsed.positions).toHaveLength(1)
    expect(parsed.positions[0].field).toBe('raw')
    const bytes = new TextEncoder().encode(parsed.cleanText)
    const decoded = new TextDecoder().decode(
      bytes.slice(parsed.positions[0].start, parsed.positions[0].end)
    )
    expect(decoded).toBe('值')
  })

  it('未成对 § 按字面保留且不产生位置', () => {
    const parsed = parseTemplate('GET http://x/\n§orphan')
    expect(parsed.positions).toEqual([])
    expect(parsed.cleanText).toContain('§orphan')
  })

  it('positionLabels 取 § 内容（空位置显示 ∅）', () => {
    expect(positionLabels('GET §a§ HTTP/1.1\nX: §§')).toEqual(['a', '∅'])
  })
})

describe('byteOffsets', () => {
  it('UTF-8 字节偏移（含 emoji 代理对）', () => {
    expect(byteOffsets('a😀b')).toEqual([0, 1, 1, 5, 6])
  })
})
