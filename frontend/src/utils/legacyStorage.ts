const LEGACY_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['goditing-settings', 'dingdong-settings'],
  ['goditing_settings', 'dingdong_settings'],
  ['goditing_repeater_data', 'dingdong_repeater_data'],
  ['goditing_repeater_layout', 'dingdong_repeater_layout'],
  ['goditing_logs', 'dingdong_logs']
]

export function migrateLegacyStorage(): void {
  try {
    for (const [legacyKey, currentKey] of LEGACY_KEYS) {
      const value = localStorage.getItem(legacyKey)
      if (value === null) continue
      if (localStorage.getItem(currentKey) === null) {
        localStorage.setItem(currentKey, value)
      }
      localStorage.removeItem(legacyKey)
    }
  } catch (error) {
    console.warn('Legacy storage migration failed:', error)
  }
}
