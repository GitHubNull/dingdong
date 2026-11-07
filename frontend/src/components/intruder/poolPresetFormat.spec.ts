import { describe, expect, it } from 'vitest'

import {
  addStatus,
  clampInt,
  createPresetDraft,
  delayModeLabel,
  delayModeShort,
  hasPresetErrors,
  normalizeStatusInput,
  poolSummary,
  removeStatus,
  validatePresetDraft
} from './poolPresetFormat'

describe('poolPresetFormat', () => {
  it('默认草稿合法', () => {
    const errors = validatePresetDraft(createPresetDraft())
    expect(hasPresetErrors(errors)).toBe(false)
  })

  it('名称/并发/延迟/步长/状态码边界校验', () => {
    expect(validatePresetDraft({ ...createPresetDraft('  '), }).name).toBe('名称不能为空')
    expect(validatePresetDraft({ ...createPresetDraft('x'.repeat(65)) }).name).toContain('64')
    expect(validatePresetDraft({ ...createPresetDraft(), concurrency: 0 }).concurrency).toBeTruthy()
    expect(validatePresetDraft({ ...createPresetDraft(), concurrency: 33 }).concurrency).toBeTruthy()
    expect(validatePresetDraft({ ...createPresetDraft(), delayMs: 60_001 }).delayMs).toBeTruthy()
    expect(
      validatePresetDraft({ ...createPresetDraft(), delayMode: 'increment', incrementStepMs: 0 })
        .incrementStepMs
    ).toBeTruthy()
    expect(
      validatePresetDraft({
        ...createPresetDraft(),
        autoThrottle: true,
        throttleStatuses: []
      }).throttleStatuses
    ).toBeTruthy()
  })

  it('数值裁剪与状态码解析', () => {
    expect(clampInt('12', 1, 32, 4)).toBe(12)
    expect(clampInt('x', 1, 32, 4)).toBe(4)
    expect(clampInt(99, 1, 32, 4)).toBe(32)
    expect(normalizeStatusInput(' 429 ')).toBe(429)
    expect(normalizeStatusInput('99')).toBeNull()
    expect(normalizeStatusInput('600')).toBeNull()
    expect(normalizeStatusInput('abc')).toBeNull()
    expect(addStatus([429], 429)).toEqual([429])
    expect(addStatus([429], 503)).toEqual([429, 503])
    expect(removeStatus([429, 503], 0)).toEqual([503])
  })

  it('延迟模式与摘要文案', () => {
    expect(delayModeLabel('fixed')).toContain('固定延迟')
    expect(delayModeShort('random')).toBe('随机')
    expect(poolSummary({ concurrency: 4, delayMs: 100, delayMode: 'increment', incrementStepMs: 50 })).toBe(
      '并发 4 · 延迟 100ms（递增） · 步长 50ms'
    )
    expect(poolSummary({ concurrency: 2, delayMs: 0, autoThrottle: true })).toBe(
      '并发 2 · 延迟 0ms（固定） · 自动节流'
    )
  })
})
