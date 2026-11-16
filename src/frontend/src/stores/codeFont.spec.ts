// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { SETTINGS_STORAGE_KEY, loadStoredSettings } from '@/services/settingsStorage'
import { codeFontSettings, resetCodeFont, setCodeFont, snapshotCodeFont } from './codeFont'
import {
  DEFAULT_CODE_FONT,
  loadCodeFontSettings,
  sanitizeCodeFont,
} from './codeFontModel'

const storedUi = (): Record<string, unknown> =>
  loadStoredSettings().ui as Record<string, unknown>

beforeEach(() => {
  localStorage.clear()
  resetCodeFont()
})

describe('sanitizeCodeFont', () => {
  it('回退缺失或非法字段到默认值', () => {
    expect(sanitizeCodeFont(undefined)).toEqual(DEFAULT_CODE_FONT)
    expect(sanitizeCodeFont({ family: '  ', size: 'big', lineHeight: null })).toEqual(
      DEFAULT_CODE_FONT,
    )
  })

  it('字号与行高夹在允许范围内', () => {
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, size: 99 }).size).toBe(24)
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, size: 5 }).size).toBe(10)
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, lineHeight: 3 }).lineHeight).toBe(2)
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, lineHeight: 0.2 }).lineHeight).toBe(1)
  })

  it('字号取整、行高保留一位小数', () => {
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, size: 13.6 }).size).toBe(14)
    expect(sanitizeCodeFont({ ...DEFAULT_CODE_FONT, lineHeight: 1.44 }).lineHeight).toBe(1.4)
  })
})

describe('codeFont store', () => {
  it('写入 ui.codeFont 时保留 ui.language', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ui: { language: 'en-US' } }))

    setCodeFont({ family: 'monospace', size: 16, lineHeight: 1.8 })

    expect(snapshotCodeFont()).toEqual({ family: 'monospace', size: 16, lineHeight: 1.8 })
    expect(storedUi()).toEqual({
      language: 'en-US',
      codeFont: { family: 'monospace', size: 16, lineHeight: 1.8 },
    })
  })

  it('能从设置对象读回字体', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ui: { codeFont: { family: 'Consolas, monospace', size: 20, lineHeight: 1.6 } },
      }),
    )

    expect(loadCodeFontSettings()).toEqual({
      family: 'Consolas, monospace',
      size: 20,
      lineHeight: 1.6,
    })
  })

  it('重置恢复默认值并持久化', () => {
    setCodeFont({ size: 20 })
    resetCodeFont()

    expect(snapshotCodeFont()).toEqual(DEFAULT_CODE_FONT)
    expect(storedUi().codeFont).toEqual(DEFAULT_CODE_FONT)
  })

  it('snapshot 与全局 store 解耦', () => {
    const snapshot = snapshotCodeFont()
    snapshot.size = 22

    expect(codeFontSettings.size).toBe(DEFAULT_CODE_FONT.size)
  })
})
