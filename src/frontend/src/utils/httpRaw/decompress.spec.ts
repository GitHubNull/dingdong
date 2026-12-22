import { describe, expect, it, vi } from 'vitest'
import * as pako from 'pako'
import { looksLikeBinaryContent, tryDecompressContent } from './decompress'

vi.mock('@/i18n', () => ({
  i18n: {
    global: {
      t: (key: string, params?: Record<string, string>) =>
        params ? `${key}|${JSON.stringify(params)}` : key
    }
  }
}))

const CHINESE_HTML =
  '\r\n\r\n<!-- Copyright (C) Microsoft Corporation. All rights reserved. -->\r\n<!DOCTYPE html>\r\n' +
  '<html>\r\n<head>\r\n    <title>正在重定向</title>\r\n' +
  '    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">\r\n</head>\r\n' +
  '<body><a href="/search?q=%E4%B8%AD%E6%96%87">搜索</a><p>正文 ► 列表 ♦ 符号</p></body></html>'

function gzipAsBinaryString(text: string): string {
  const bytes = pako.gzip(text)
  let result = ''
  for (let i = 0; i < bytes.length; i++) result += String.fromCharCode(bytes[i])
  return result
}

describe('looksLikeBinaryContent', () => {
  it('treats valid unicode text as text', () => {
    expect(looksLikeBinaryContent('<!doctype html><title>正在重定向</title>')).toBe(false)
    expect(looksLikeBinaryContent('emoji 😀 与符号 ► ♦')).toBe(false)
    expect(looksLikeBinaryContent('')).toBe(false)
  })

  it('flags control-char and replacement-char heavy samples', () => {
    expect(looksLikeBinaryContent('\x00abc')).toBe(true)
    expect(looksLikeBinaryContent('\x01\x02\x03\x04\x05\x06\x07\x0b\x0c\x0e\x0f<table>')).toBe(true)
    expect(looksLikeBinaryContent('\ufffd'.repeat(20) + 'text')).toBe(true)
  })

  it('tolerates a single suspicious char mixed into text', () => {
    const text = '<!doctype html><title>正常页面</title>' + '\ufffd' + '正文'.repeat(50)
    expect(looksLikeBinaryContent(text)).toBe(false)
  })
})

describe('tryDecompressContent', () => {
  it('keeps utf-8 html containing CJK unchanged', () => {
    expect(tryDecompressContent(CHINESE_HTML, 'text/html; charset=utf-8', '')).toBe(CHINESE_HTML)
  })

  it('keeps plain text with symbols and percent-encoded urls unchanged', () => {
    const content = '搜索 ► 列表 ♦ 符号 /search?q=%E4%B8%AD'
    expect(tryDecompressContent(content, 'text/html; charset=utf-8', '')).toBe(content)
  })

  it('inflates gzip bytes carried as a binary string', () => {
    const original = 'const message = "hello gzip"'
    const compressed = gzipAsBinaryString(original)
    expect(tryDecompressContent(compressed, 'application/javascript', 'gzip')).toBe(original)
  })

  it('still reports genuinely binary text content', () => {
    const binary = '\x00\x01\x02\x03\x05\x06\x07\x08\x0b\x0c\x0e\x0f<html>乱码</html>'
    const result = tryDecompressContent(binary, 'text/html; charset=utf-8', '')
    expect(result).toContain('request.raw.jsAbnormalBlock')
  })
})
