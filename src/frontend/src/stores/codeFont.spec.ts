// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import {
  applyLoadedCodeFont,
  codeFontSettings,
  resetCodeFont,
  setCodeFont,
  snapshotCodeFont,
} from './codeFont'
import { DEFAULT_CODE_FONT, sanitizeCodeFont } from './codeFontModel'

beforeEach(() => {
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
  it('应用后端读回的字体设置', () => {
    applyLoadedCodeFont({ family: 'Consolas, monospace', size: 20, lineHeight: 1.6 })

    expect(snapshotCodeFont()).toEqual({
      family: 'Consolas, monospace',
      size: 20,
      lineHeight: 1.6,
    })
  })

  it('应用非法字段时逐项回退默认值', () => {
    applyLoadedCodeFont({ family: '  ', size: 99, lineHeight: 5 })

    expect(snapshotCodeFont()).toEqual({
      family: DEFAULT_CODE_FONT.family,
      size: 24,
      lineHeight: 2,
    })
  })

  it('setCodeFont 只更新运行时值', () => {
    setCodeFont({ family: 'monospace', size: 16, lineHeight: 1.8 })

    expect(snapshotCodeFont()).toEqual({ family: 'monospace', size: 16, lineHeight: 1.8 })
  })

  it('重置恢复默认值', () => {
    setCodeFont({ size: 20 })
    resetCodeFont()

    expect(snapshotCodeFont()).toEqual(DEFAULT_CODE_FONT)
  })

  it('snapshot 与全局 store 解耦', () => {
    const snapshot = snapshotCodeFont()
    snapshot.size = 22

    expect(codeFontSettings.size).toBe(DEFAULT_CODE_FONT.size)
  })
})