import { describe, expect, it } from 'vitest'
import {
  BODY_SYNTAX_MAX_BYTES,
  clipTokensToRange,
  detectBodyLanguage,
  FULL_SYNTAX_MAX_BYTES,
  parseMessageLayout,
  sniffBodyLanguage,
  SYNTAX_TOKENS,
  tokenizeBody,
  tokenizeHeaders,
  tokenizeMessage,
  tokensToHtml
} from './httpSyntax'

const JSON_REQUEST = [
  'POST /api/users HTTP/1.1',
  'Host: example.com',
  'Content-Type: application/json; charset=utf-8',
  'Content-Length: 25',
  '',
  '{"name":"alice","age":30,"ok":true}'
].join('\r\n')

describe('parseMessageLayout', () => {
  it('按 \\r\\n\\r\\n 拆分 headers/body 并提取 Content-Type', () => {
    const layout = parseMessageLayout(JSON_REQUEST)
    expect(layout.isHttp).toBe(true)
    expect(layout.headersEnd).not.toBeNull()
    expect(layout.bodyStart).not.toBeNull()
    expect(layout.contentType).toBe('application/json; charset=utf-8')
  })

  it('兼容 \\n\\n 行尾', () => {
    const layout = parseMessageLayout('HTTP/1.1 200 OK\nContent-Type: text/html\n\n<html></html>')
    expect(layout.isHttp).toBe(true)
    expect(layout.contentType).toBe('text/html')
    expect(layout.bodyStart).toBe('HTTP/1.1 200 OK\nContent-Type: text/html\n\n'.length)
  })

  it('无空行分隔时 headersEnd/bodyStart 为 null', () => {
    const layout = parseMessageLayout('GET /foo HTTP/1.1\nHost: example.com')
    expect(layout.isHttp).toBe(true)
    expect(layout.headersEnd).toBeNull()
    expect(layout.bodyStart).toBeNull()
  })

  it('Content-Type 提取不区分大小写', () => {
    const layout = parseMessageLayout('HTTP/1.1 200 OK\ncOnTeNt-TyPe: text/xml\n\n<a/>')
    expect(layout.contentType).toBe('text/xml')
  })

  it('有 \\n\\n 但首行不像 HTTP 时报文判定为非 HTTP', () => {
    const layout = parseMessageLayout('hello world\n\nfoo bar')
    expect(layout.isHttp).toBe(false)
  })
})

describe('detectBodyLanguage', () => {
  const cases: Array<[string, string | null]> = [
    ['application/json', 'json'],
    ['application/vnd.api+json', 'json'],
    ['text/json; charset=utf-8', 'json'],
    ['text/xml', 'xml'],
    ['application/atom+xml', 'xml'],
    ['text/html', 'html'],
    ['application/xhtml+xml', 'html'],
    ['text/css', 'css'],
    ['application/javascript', 'javascript'],
    ['text/javascript', 'javascript'],
    ['application/x-javascript', 'javascript'],
    ['text/plain', null],
    ['application/octet-stream', null],
    ['application/x-www-form-urlencoded', null],
    ['image/png', null],
    ['', null],
    [undefined as unknown as string, null]
  ]
  it.each(cases)('%s → %s', (contentType, expected) => {
    expect(detectBodyLanguage(contentType)).toBe(expected)
  })
})

describe('sniffBodyLanguage', () => {
  it('JSON 文本嗅探为 json', () => {
    expect(sniffBodyLanguage('{"a":1}')).toBe('json')
    expect(sniffBodyLanguage('[1,2,3]')).toBe('json')
  })

  it('XML 嗅探为 xml，doctype/html 嗅探为 html', () => {
    expect(sniffBodyLanguage('<root><a/></root>')).toBe('xml')
    expect(sniffBodyLanguage('<!DOCTYPE html><html></html>')).toBe('html')
    expect(sniffBodyLanguage('<html lang="en"></html>')).toBe('html')
  })

  it('中文描述文本返回 null', () => {
    expect(sniffBodyLanguage('连接已关闭（正常关闭）')).toBeNull()
    expect(sniffBodyLanguage('plain text')).toBeNull()
  })

  it('超阈值文本直接返回 null', () => {
    expect(sniffBodyLanguage('a'.repeat(BODY_SYNTAX_MAX_BYTES + 1))).toBeNull()
  })
})

describe('tokenizeHeaders', () => {
  it('首行为 meta，头名 property，头值 string，偏移正确', () => {
    const text = 'GET /a HTTP/1.1\r\nHost: example.com\r\nX-Test:  v\r\nbroken line'
    const tokens = tokenizeHeaders(text, text.length)

    const meta = tokens.find(t => t.className === SYNTAX_TOKENS.meta)
    expect(meta && text.slice(meta.from, meta.to)).toBe('GET /a HTTP/1.1')

    const names = tokens.filter(t => t.className === SYNTAX_TOKENS.property).map(t => text.slice(t.from, t.to))
    expect(names).toEqual(['Host', 'X-Test'])

    const values = tokens.filter(t => t.className === SYNTAX_TOKENS.string).map(t => text.slice(t.from, t.to))
    expect(values).toEqual(['example.com', 'v'])
  })
})

describe('tokenizeBody', () => {
  it('JSON 产出 property/string/number 且偏移可还原原文', () => {
    const body = '{"name":"alice","age":30}'
    const tokens = tokenizeBody(body, 'json')
    expect(tokens.length).toBeGreaterThan(0)
    const classes = tokens.map(t => t.className)
    expect(classes).toContain(SYNTAX_TOKENS.property)
    expect(classes).toContain(SYNTAX_TOKENS.string)
    expect(classes).toContain(SYNTAX_TOKENS.number)
    for (const token of tokens) {
      expect(body.slice(token.from, token.to).length).toBeGreaterThan(0)
    }
  })

  it('XML 产出 keyword（tag）/property（attribute）', () => {
    const tokens = tokenizeBody('<root attr="v"><child/></root>', 'xml')
    const classes = tokens.map(t => t.className)
    expect(classes).toContain(SYNTAX_TOKENS.keyword)
    expect(classes).toContain(SYNTAX_TOKENS.property)
  })

  it('HTML 内嵌 style/script 经混合解析产出 css/js token', () => {
    const tokens = tokenizeBody('<html><style>.a{color:red}</style><script>var x=1;</script></html>', 'html')
    const classes = tokens.map(t => t.className)
    expect(classes).toContain(SYNTAX_TOKENS.property) // style 里的属性名 color
    expect(classes).toContain(SYNTAX_TOKENS.keyword) // var / html 标签
    expect(classes).toContain(SYNTAX_TOKENS.number) // js 数字 1
  })

  it('CSS 产出 property；JavaScript 产出 keyword/number', () => {
    expect(tokenizeBody('a{color:red}', 'css').map(t => t.className)).toContain(SYNTAX_TOKENS.property)
    const jsClasses = tokenizeBody('const x = 42;', 'javascript').map(t => t.className)
    expect(jsClasses).toContain(SYNTAX_TOKENS.keyword)
    expect(jsClasses).toContain(SYNTAX_TOKENS.number)
  })

  it('offset 正确映射回文档坐标', () => {
    const tokens = tokenizeBody('{"a":1}', 'json', 100)
    expect(tokens.every(t => t.from >= 100)).toBe(true)
  })
})

describe('tokenizeMessage', () => {
  it('HTTP 报文：headers 与 body token 合并、升序且不重叠', () => {
    const tokens = tokenizeMessage(JSON_REQUEST)
    expect(tokens.length).toBeGreaterThan(0)
    const classes = tokens.map(t => t.className)
    expect(classes).toContain(SYNTAX_TOKENS.meta)
    expect(classes).toContain(SYNTAX_TOKENS.property)
    expect(classes).toContain(SYNTAX_TOKENS.string)
    expect(classes).toContain(SYNTAX_TOKENS.number)
    for (let i = 1; i < tokens.length; i++) {
      expect(tokens[i].from).toBeGreaterThanOrEqual(tokens[i - 1].to)
    }
  })

  it('body 超阈值时只跳 body、headers 仍高亮', () => {
    const bigBody = 'a'.repeat(BODY_SYNTAX_MAX_BYTES + 1)
    const message = `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\r\n${bigBody}`
    const tokens = tokenizeMessage(message)
    expect(tokens.length).toBeGreaterThan(0)
    expect(tokens.every(t => t.to < message.indexOf(bigBody))).toBe(true)
  })

  it('全文超阈值整体跳过', () => {
    const text = 'a'.repeat(FULL_SYNTAX_MAX_BYTES + 1)
    expect(tokenizeMessage(text)).toEqual([])
  })

  it('WS 帧降级：JSON 文本按 json 高亮，中文描述无 token', () => {
    const wsJson = tokenizeMessage('{"type":"message","id":1}')
    expect(wsJson.map(t => t.className)).toContain(SYNTAX_TOKENS.property)
    expect(tokenizeMessage('连接已关闭（正常关闭）')).toEqual([])
  })

  it('无 body 的请求 headers 整体高亮', () => {
    const tokens = tokenizeMessage('GET /a HTTP/1.1\r\nHost: example.com')
    expect(tokens.map(t => t.className)).toContain(SYNTAX_TOKENS.property)
  })
})

describe('clipTokensToRange', () => {
  const tokens = [
    { from: 2, to: 6, className: 'a' },
    { from: 8, to: 20, className: 'b' },
    { from: 25, to: 30, className: 'c' }
  ]

  it('裁剪交叉区间并重定坐标基', () => {
    expect(clipTokensToRange(tokens, 10, 22)).toEqual([
      { from: 0, to: 10, className: 'b' }
    ])
  })

  it('完全在区间外的 token 丢弃', () => {
    expect(clipTokensToRange(tokens, 6, 8)).toEqual([])
  })
})

describe('tokensToHtml', () => {
  it('按 token 区间包 span 且逐段转义', () => {
    const text = '{"a":"<x>"}'
    const tokens = tokenizeBody(text, 'json')
    const html = tokensToHtml(text, tokens)
    expect(html).toContain('&lt;x&gt;')
    expect(html).toContain('<span class="dd-tok-property">')
    expect(html).not.toContain('<x>')
  })

  it('无 token 时输出纯转义文本', () => {
    expect(tokensToHtml('<b>&', [])).toBe('&lt;b&gt;&amp;')
  })
})
