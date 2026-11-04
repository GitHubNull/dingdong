import { describe, expect, it } from 'vitest'

import type { IntruderBaseRequest } from '@/services/api'
import {
  autoPositions,
  byteOffsets,
  clearMarkers,
  parseTemplate,
  positionFromSelection,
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

describe('renderTemplate / parseTemplate 往返', () => {
  it('注入与解析 § 位置一致', () => {
    const urlOffsets = byteOffsets(baseRequest.url)
    const positions = [
      {
        field: 'url' as const,
        start: urlOffsets[baseRequest.url.indexOf('admin')],
        end: urlOffsets[baseRequest.url.indexOf('admin') + 5]
      },
      { field: 'body' as const, start: 5, end: 10 },
      { field: 'header:Cookie' as const, start: 4, end: 10 }
    ]
    const { text, markers } = renderTemplate(baseRequest, positions)
    expect(markers).toHaveLength(3)
    expect(text).toContain('§admin§')
    expect(text).toContain('§alice§')

    const parsed = parseTemplate(text)
    expect(parsed.request.method).toBe('POST')
    expect(parsed.request.url).toBe(baseRequest.url)
    expect(parsed.request.headers['Content-Type']).toBe('application/x-www-form-urlencoded')
    expect(parsed.request.body).toBe(baseRequest.body)
    // parseTemplate 按文档顺序返回位置（URL → Cookie → body）
    expect(parsed.positions).toEqual([positions[0], positions[2], positions[1]])
  })

  it('多字节字符使用 UTF-8 字节偏移', () => {
    const request: IntruderBaseRequest = {
      method: 'GET',
      url: 'http://例子.com/?q=值',
      headers: {},
      body: ''
    }
    const offsets = byteOffsets(request.url)
    const qIndex = request.url.indexOf('值')
    const positions = [{ field: 'url' as const, start: offsets[qIndex], end: offsets[qIndex + 1] }]
    const { text } = renderTemplate(request, positions)
    expect(text).toContain('§值§')
    const parsed = parseTemplate(text)
    expect(parsed.positions).toEqual(positions)
  })

  it('不成对的 § 被忽略', () => {
    const parsed = parseTemplate('GET http://a/?x=1 HTTP/1.1\n\n§orphan')
    expect(parsed.positions).toEqual([])
  })
})

describe('autoPositions', () => {
  it('标记 query 值、Cookie 值与表单值', () => {
    const positions = autoPositions(baseRequest)
    expect(positions).toHaveLength(6)
    const urlPositions = positions.filter((position) => position.field === 'url')
    expect(urlPositions).toHaveLength(2)
    const cookiePositions = positions.filter((position) => position.field === 'header:Cookie')
    expect(cookiePositions).toHaveLength(2)
    const bodyPositions = positions.filter((position) => position.field === 'body')
    expect(bodyPositions).toHaveLength(2)
  })

  it('JSON 正文标记基本值', () => {
    const request: IntruderBaseRequest = {
      method: 'POST',
      url: 'http://example.com/api',
      headers: { 'Content-Type': 'application/json' },
      body: '{"user":"admin","age":30,"ok":true}'
    }
    const positions = autoPositions(request)
    expect(positions).toHaveLength(3)
    const rendered = renderTemplate(request, positions)
    expect(rendered.text).toContain('§"admin"§')
    expect(rendered.text).toContain('§30§')
  })
})

describe('positionFromSelection / clearMarkers', () => {
  it('选区落在字段内生成位置，跨字段返回 null', () => {
    const rendered = renderTemplate(baseRequest, [])
    const urlValue = rendered.text.indexOf('admin')
    const position = positionFromSelection(rendered.text, urlValue, urlValue + 5)
    expect(position).not.toBeNull()
    expect(position?.field).toBe('url')
    expect(clearMarkers(rendered.text)).not.toContain('§')
  })
})
