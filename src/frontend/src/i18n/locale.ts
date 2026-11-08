import { loadStoredSettings } from '@/services/settingsStorage'

export const SUPPORTED_LOCALES = ['zh-CN', 'en-US'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'zh-CN'

export function normalizeLocale(value: unknown): Locale {
  return SUPPORTED_LOCALES.includes(value as Locale) ? (value as Locale) : DEFAULT_LOCALE
}

export function getStoredLocale(): Locale {
  const ui = loadStoredSettings().ui
  if (typeof ui !== 'object' || ui === null || Array.isArray(ui)) return DEFAULT_LOCALE
  return normalizeLocale((ui as Record<string, unknown>).language)
}
