import { createI18n } from 'vue-i18n'
import { DEFAULT_LOCALE, normalizeLocale, type Locale } from './locale'
import { messages } from './messages'

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: DEFAULT_LOCALE,
  fallbackLocale: DEFAULT_LOCALE,
  messages
})

export function syncDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
  document.title = i18n.global.t('app.title')
}

export function setLocale(value: unknown): Locale {
  const locale = normalizeLocale(value)
  i18n.global.locale.value = locale
  syncDocumentLocale(locale)
  return locale
}

export { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './locale'
export type { Locale } from './locale'