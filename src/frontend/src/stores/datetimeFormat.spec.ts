import { beforeEach, describe, expect, it } from 'vitest'

import {
  applyDatetimeSettings,
  buildTimestampedFileName,
  datetimeSettingsSnapshot,
  effectivePattern,
  filenameStamp,
  formatDateOnly,
  formatDateTime,
  formatDateTimeMs,
  formatTimeOnly
} from './datetimeFormat'

const sample = new Date(2026, 11, 24, 18, 56, 7, 123) // 本地 2026-12-24 18:56:07.123

describe('datetimeFormat store', () => {
  beforeEach(() => {
    applyDatetimeSettings({ mode: 'manual', pattern: 'YYYY-MM-DD HH:mm:ss' })
  })

  it('manual 模式固定使用模板', () => {
    expect(effectivePattern()).toBe('YYYY-MM-DD HH:mm:ss')
    expect(formatDateTime(sample)).toBe('2026-12-24 18:56:07')
    expect(formatTimeOnly(sample)).toBe('18:56:07')
    expect(formatDateOnly(sample)).toBe('2026-12-24')
  })

  it('formatDateTimeMs 追加毫秒；模板含分数位时不重复', () => {
    expect(formatDateTimeMs(sample)).toBe('2026-12-24 18:56:07.123')
    applyDatetimeSettings({ mode: 'manual', pattern: 'YYYY-MM-DD HH:mm:ss.SSS' })
    expect(formatDateTimeMs(sample)).toBe('2026-12-24 18:56:07.123')
  })

  it('非法输入回退 -，可自定义回退', () => {
    expect(formatDateTime('not-a-date')).toBe('-')
    expect(formatDateTime('not-a-date', { fallback: '原样' })).toBe('原样')
  })

  it('naiveUtc 将朴素串按 UTC 解析', () => {
    const utc = formatDateTime('2026-12-24 18:56:07', { naiveUtc: true })
    const local = formatDateTime('2026-12-24 18:56:07')
    // 两者相差一个时区偏移（非 0 时区下必然不同）
    expect(utc === local).toBe(new Date().getTimezoneOffset() === 0)
  })

  it('auto 模式跟随系统地区', () => {
    applyDatetimeSettings({ mode: 'auto', pattern: 'DD.MM.YYYY HH:mm:ss' })
    expect(effectivePattern()).toBeTruthy()
    expect(datetimeSettingsSnapshot().mode).toBe('auto')
  })

  it('非法模板回退默认', () => {
    applyDatetimeSettings({ mode: 'manual', pattern: 'not a pattern ZZ' })
    expect(effectivePattern()).toBe('YYYY-MM-DD HH:mm:ss')
  })

  it('缺字段回退默认', () => {
    applyDatetimeSettings(null)
    expect(datetimeSettingsSnapshot()).toEqual({ mode: 'auto', pattern: 'YYYY-MM-DD HH:mm:ss' })
  })

  it('filenameStamp 与 buildTimestampedFileName 文件名安全', () => {
    expect(filenameStamp(sample)).toBe('2026-12-24_18-56-07')
    expect(buildTimestampedFileName('dingdong-logs', 'log', sample)).toBe(
      'dingdong-logs-2026-12-24_18-56-07.log'
    )
  })

  it('美式模板下文件名时间戳同样安全', () => {
    applyDatetimeSettings({ mode: 'manual', pattern: 'MM/DD/YYYY hh:mm:ss A' })
    expect(buildTimestampedFileName('dingdong-export', 'json', sample)).toBe(
      'dingdong-export-12-24-2026_06-56-07_PM.json'
    )
  })
})
