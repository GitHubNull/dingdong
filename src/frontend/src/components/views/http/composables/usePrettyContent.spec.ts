import { describe, expect, it, vi } from 'vitest'
import { canPretty, splitAndDecompress } from './usePrettyContent'

vi.mock('@/i18n', () => ({
  i18n: {
    global: {
      t: (key: string) => key
    }
  }
}))

const CHINESE_HTML =
  '<!-- Copyright (C) Example -->\r\n<!DOCTYPE html>\r\n<html lang="zh-CN">\r\n<head>\r\n' +
  '<title>正在重定向</title>\r\n</head>\r\n<body><a href="/q?x=%E4%B8%AD">搜索</a></body>\r\n</html>'

const RAW_RESPONSE =
  'HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: 1\r\n\r\n' +
  CHINESE_HTML

describe('splitAndDecompress', () => {
  it('keeps chinese html body unchanged', () => {
    const split = splitAndDecompress(RAW_RESPONSE)
    expect(split).not.toBeNull()
    expect(split?.bodyPart).toBe(CHINESE_HTML)
  })

  it('marks chinese html as pretty-able', () => {
    expect(canPretty(RAW_RESPONSE)).toBe(true)
  })
})
