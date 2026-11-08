export const SETTINGS_STORAGE_KEY = 'dingdong_settings'

type StoredSettings = Record<string, unknown>

const isRecord = (value: unknown): value is StoredSettings =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function loadStoredSettings(): StoredSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function saveStoredSettings(settings: unknown): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}

export function saveStoredLanguage(language: string): void {
  const settings = loadStoredSettings()
  const ui = isRecord(settings.ui) ? settings.ui : {}
  saveStoredSettings({ ...settings, ui: { ...ui, language } })
}
