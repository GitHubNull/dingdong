import { describe, expect, it } from 'vitest'

import {
  autoPatternForLocale,
  DEFAULT_DATETIME_PATTERN,
  dateSubpattern,
  formatByPattern,
  formatFilenameStamp,
  parseDateInput,
  sanitizeFilenamePart,
  timeSubpattern,
  tokenizePattern,
  validateDatetimePattern
} from './datetime'

const sample = new Date(2026, 11, 24, 18, 56, 7, 123) // 本地 2026-12-24 18:56:07.123

describe('formatByPattern', () => {
  it('中国标准格式', () => {
    expect(formatByPattern(sample, 'YYYY-MM-DD HH:mm:ss')).toBe('2026-12-24 18:56:07')
  })

  it('支持毫秒与 0.1 毫秒', () => {
    expect(formatByPattern(sample, 'YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-12-24 18:56:07.123')
    expect(formatByPattern(sample, 'YYYY-MM-DD HH:mm:ss.SSSS')).toBe('2026-12-24 18:56:07.1230')
  })

  it('12 小时制与 AM/PM', () => {
    expect(formatByPattern(sample, 'MM/DD/YYYY hh:mm:ss A')).toBe('12/24/2026 06:56:07 PM')
    expect(formatByPattern(new Date(2026, 0, 1, 0, 5, 6), 'hh:mm:ss a')).toBe('12:05:06 am')
    expect(formatByPattern(new Date(2026, 0, 1, 12, 0, 0), 'hh:mm:ss A')).toBe('12:00:00 PM')
  })

  it('中文字面量原样输出', () => {
    expect(formatByPattern(sample, 'YYYY年MM月DD日 HH时mm分ss秒')).toBe('2026年12月24日 18时56分07秒')
  })

  it('补零', () => {
    const d = new Date(2026, 0, 2, 3, 4, 5, 6)
    expect(formatByPattern(d, 'YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-01-02 03:04:05.006')
  })
})

describe('tokenizePattern', () => {
  it('最长匹配优先（SSSS 不被拆成 SSS+S）', () => {
    const parts = tokenizePattern('HH:mm:ss.SSSS')
    expect(parts.map((p) => p.text)).toEqual(['HH', ':', 'mm', ':', 'ss', '.', 'SSSS'])
  })
})

describe('validateDatetimePattern', () => {
  it('接受合法模板', () => {
    expect(validateDatetimePattern(DEFAULT_DATETIME_PATTERN)).toBeNull()
    expect(validateDatetimePattern('YYYY年MM月DD日 HH时mm分ss秒')).toBeNull()
    expect(validateDatetimePattern('MM/DD/YYYY hh:mm:ss A')).toBeNull()
    expect(validateDatetimePattern('DD.MM.YYYY HH:mm:ss.SSS')).toBeNull()
  })

  it('拒绝空与超长', () => {
    expect(validateDatetimePattern('  ')).not.toBeNull()
    expect(validateDatetimePattern(`YYYY-MM-DD HH:mm:ss ${'x'.repeat(64)}`)).not.toBeNull()
  })

  it('拒绝未知字母与缺少必需占位符', () => {
    expect(validateDatetimePattern('YYYY-MM-DD HH:mm:ss ZZ')).not.toBeNull()
    expect(validateDatetimePattern('YYYY-MM-DD')).not.toBeNull()
    expect(validateDatetimePattern('HH:mm:ss')).not.toBeNull()
  })
})

describe('autoPatternForLocale', () => {
  it('按地区映射', () => {
    expect(autoPatternForLocale('zh-CN')).toBe('YYYY-MM-DD HH:mm:ss')
    expect(autoPatternForLocale('en-US')).toBe('MM/DD/YYYY hh:mm:ss A')
    expect(autoPatternForLocale('en-GB')).toBe('DD/MM/YYYY HH:mm:ss')
    expect(autoPatternForLocale('de-DE')).toBe('DD.MM.YYYY HH:mm:ss')
    expect(autoPatternForLocale('ja-JP')).toBe('YYYY/MM/DD HH:mm:ss')
  })

  it('未知地区回退中国标准', () => {
    expect(autoPatternForLocale('xx-YY')).toBe(DEFAULT_DATETIME_PATTERN)
  })
})

describe('timeSubpattern / dateSubpattern', () => {
  it('提取子模板', () => {
    expect(timeSubpattern('YYYY-MM-DD HH:mm:ss')).toBe('HH:mm:ss')
    expect(dateSubpattern('YYYY-MM-DD HH:mm:ss')).toBe('YYYY-MM-DD')
    expect(timeSubpattern('MM/DD/YYYY hh:mm:ss A')).toBe('hh:mm:ss A')
    expect(dateSubpattern('MM/DD/YYYY hh:mm:ss A')).toBe('MM/DD/YYYY')
    expect(timeSubpattern('DD.MM.YYYY HH:mm:ss')).toBe('HH:mm:ss')
    expect(dateSubpattern('DD.MM.YYYY HH:mm:ss')).toBe('DD.MM.YYYY')
  })
})

describe('parseDateInput', () => {
  it('朴素串默认按本地解析', () => {
    const date = parseDateInput('2026-12-24 18:56:07')
    expect(date).not.toBeNull()
    expect(date!.getFullYear()).toBe(2026)
    expect(date!.getHours()).toBe(18)
  })

  it('naiveUtc 按 UTC 解析', () => {
    const local = parseDateInput('2026-12-24 18:56:07', false)!
    const utc = parseDateInput('2026-12-24 18:56:07', true)!
    expect(utc.getTime() - local.getTime()).toBe(-new Date().getTimezoneOffset() * 60_000)
  })

  it('显式时区直接解析', () => {
    const date = parseDateInput('2026-12-24T18:56:07.123Z')
    expect(date).not.toBeNull()
    expect(date!.getMilliseconds()).toBe(123)
  })

  it('非法输入返回 null', () => {
    expect(parseDateInput('not-a-date')).toBeNull()
    expect(parseDateInput('')).toBeNull()
    expect(parseDateInput(null)).toBeNull()
  })
})

describe('sanitizeFilenamePart', () => {
  it('非法字符转 -，空白折叠为 _，保留连字符与中文', () => {
    expect(sanitizeFilenamePart('2026-12-24 18:56:07')).toBe('2026-12-24_18-56-07')
    expect(sanitizeFilenamePart('12/24/2026 06:56:07 PM')).toBe('12-24-2026_06-56-07_PM')
    expect(sanitizeFilenamePart('2026年12月24日 18时56分07秒')).toBe('2026年12月24日_18时56分07秒')
  })
})

describe('formatFilenameStamp', () => {
  it('按模板生成文件名安全时间戳', () => {
    expect(formatFilenameStamp(sample, 'YYYY-MM-DD HH:mm:ss')).toBe('2026-12-24_18-56-07')
    expect(formatFilenameStamp(sample, 'MM/DD/YYYY hh:mm:ss A')).toBe('12-24-2026_06-56-07_PM')
  })
})
