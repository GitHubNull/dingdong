import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n, setLocale } from './index'
import { normalizeLocale } from './locale'
import { messages } from './messages'

function leafPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix]
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) =>
    leafPaths(child, prefix ? `${prefix}.${key}` : key)
  )
}

function leafEntries(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix, value]]
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) =>
    leafEntries(child, prefix ? `${prefix}.${key}` : key)
  )
}

describe('locale', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      documentElement: { lang: '' },
      title: ''
    })
    setLocale('zh-CN')
  })

  it('defaults to Chinese and rejects unsupported locales', () => {
    expect(normalizeLocale(undefined)).toBe('zh-CN')
    expect(normalizeLocale('en')).toBe('zh-CN')
    expect(normalizeLocale('en-US')).toBe('en-US')
  })

  it('switches immediately and updates the document', () => {
    expect(setLocale('en-US')).toBe('en-US')
    expect(i18n.global.locale.value).toBe('en-US')
    expect(i18n.global.t('layout.nav.proxy')).toBe('Proxy')
    expect(document.documentElement.lang).toBe('en-US')
    expect(document.title).toBe('Dingdong - HTTP Proxy Capture & Replay')

    expect(setLocale('unsupported')).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
  })

  it('keeps Chinese and English dictionary keys aligned', () => {
    expect(leafPaths(messages['en-US']).sort()).toEqual(leafPaths(messages['zh-CN']).sort())
  })

  it('compiles every message template in both locales', () => {
    const failures: string[] = []
    for (const locale of ['zh-CN', 'en-US'] as const) {
      i18n.global.locale.value = locale
      for (const [key, message] of leafEntries(messages[locale])) {
        try {
          i18n.global.t(key)
        } catch (error) {
          failures.push(`${locale}:${key}: ${(error as Error).message} :: ${message}`)
        }
      }
    }
    i18n.global.locale.value = 'zh-CN'
    expect(failures).toEqual([])
    expect(i18n.global.t('authz.api.expressionHints.XPATH')).toContain('//api/@path')
  })
})