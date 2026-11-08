import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n, setLocale } from './index'
import { getStoredLocale, normalizeLocale } from './locale'
import { messages } from './messages'
import { SETTINGS_STORAGE_KEY } from '@/services/settingsStorage'

const storage = new Map<string, string>()

function leafPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix]
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) =>
    leafPaths(child, prefix ? `${prefix}.${key}` : key)
  )
}

describe('locale', () => {
  beforeEach(() => {
    storage.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key)
    })
    vi.stubGlobal('document', {
      documentElement: { lang: '' },
      title: ''
    })
    setLocale('zh-CN', false)
  })

  it('defaults to Chinese and rejects unsupported locales', () => {
    expect(normalizeLocale(undefined)).toBe('zh-CN')
    expect(normalizeLocale('en')).toBe('zh-CN')
    expect(normalizeLocale('en-US')).toBe('en-US')
    expect(getStoredLocale()).toBe('zh-CN')
  })

  it('restores English and survives corrupted storage', () => {
    storage.set(SETTINGS_STORAGE_KEY, JSON.stringify({ ui: { language: 'en-US' } }))
    expect(getStoredLocale()).toBe('en-US')
    storage.set(SETTINGS_STORAGE_KEY, '{broken')
    expect(getStoredLocale()).toBe('zh-CN')
  })

  it('switches immediately, updates the document and preserves unrelated settings', () => {
    storage.set(SETTINGS_STORAGE_KEY, JSON.stringify({
      proxy: { port: 8899 },
      ui: { theme: 'light', language: 'zh-CN' }
    }))
    expect(setLocale('en-US')).toBe('en-US')
    expect(i18n.global.locale.value).toBe('en-US')
    expect(i18n.global.t('layout.nav.proxy')).toBe('Proxy')
    expect(document.documentElement.lang).toBe('en-US')
    expect(document.title).toBe('Dingdong - HTTP Proxy Capture & Replay')
    expect(JSON.parse(storage.get(SETTINGS_STORAGE_KEY) ?? '{}')).toEqual({
      proxy: { port: 8899 },
      ui: { theme: 'light', language: 'en-US' }
    })
  })

  it('keeps Chinese and English dictionary keys aligned', () => {
    expect(leafPaths(messages['en-US']).sort()).toEqual(leafPaths(messages['zh-CN']).sort())
  })
})
