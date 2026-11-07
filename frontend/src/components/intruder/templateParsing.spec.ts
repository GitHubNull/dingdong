import { describe, expect, it } from 'vitest'

import { autoRanges, parseRequestTemplate } from './templateParsing'

const formTemplate = `POST http://example.com/login?user=admin&role=user HTTP/1.1
Host: example.com
Content-Type: application/x-www-form-urlencoded
Cookie: sid=abc123; theme=dark

name=alice&age=30`

describe('parseRequestTemplate', () => {
  it('解析请求行、请求头与正文', () => {
    const layout = parseRequestTemplate(formTemplate)
    expect(layout.errors).toEqual([])
    expect(layout.request.method).toBe('POST')
    expect(layout.request.url).toBe('http://example.com/login?user=admin&role=user')
    expect(layout.request.headers.Host).toBe('example.com')
    expect(layout.request.headers.Cookie).toBe('sid=abc123; theme=dark')
    expect(layout.request.body).toBe('name=alice&age=30')
    expect(layout.bodyStart).toBe(formTemplate.indexOf('name=alice'))
  })

  it('支持 CRLF 且头值不残留 \\r', () => {
    const layout = parseRequestTemplate('GET http://example.com/\r\nHost: x\r\n\r\nbody')
    expect(layout.errors).toEqual([])
    expect(layout.request.headers.Host).toBe('x')
    expect(layout.request.body).toBe('body')
  })

  it('拒绝相对 URL、重复头与折行头', () => {
    expect(parseRequestTemplate('GET /relative HTTP/1.1\n\n').errors.join('|')).toContain('URL')
    expect(
      parseRequestTemplate('GET http://example.com/\nHost: a\nhost: b\n\n').errors.join('|')
    ).toContain('重复请求头')
    expect(
      parseRequestTemplate('GET http://example.com/\nX: a\n b\n\n').errors.join('|')
    ).toContain('折行')
  })

  it('正文保留空行', () => {
    const layout = parseRequestTemplate('POST http://example.com/\n\nline1\n\nline2')
    expect(layout.request.body).toBe('line1\n\nline2')
  })
})

describe('autoRanges', () => {
  it('标记 query、Cookie、表单值', () => {
    const layout = parseRequestTemplate(formTemplate)
    const ranges = autoRanges(layout)
    expect(ranges).toHaveLength(6)
    const values = ranges.map((range) => formTemplate.slice(range.start, range.end))
    expect(values).toEqual(['admin', 'user', 'abc123', 'dark', 'alice', '30'])
  })

  it('标记 JSON 基本值（字符串含引号）', () => {
    const template =
      'POST http://example.com/api HTTP/1.1\nContent-Type: application/json\n\n{"user":"admin","age":30,"ok":true}'
    const layout = parseRequestTemplate(template)
    const values = autoRanges(layout).map((range) => template.slice(range.start, range.end))
    expect(values).toEqual(['"admin"', '30', 'true'])
  })

  it('多字节值使用字符下标', () => {
    const template = 'GET http://例子.com/?q=值\n\n'
    const layout = parseRequestTemplate(template)
    const ranges = autoRanges(layout)
    expect(ranges).toHaveLength(1)
    expect(template.slice(ranges[0].start, ranges[0].end)).toBe('值')
  })
})
