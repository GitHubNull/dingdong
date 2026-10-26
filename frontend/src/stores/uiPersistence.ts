import type { Settings } from '../types/ui'

export const SETTINGS_STORAGE_KEY = 'dingdong-settings'

/**
 * 读取持久化设置快照；未保存时返回 undefined。
 * 解析错误向上抛给调用方，由 store 统一记录。
 */
export function readStoredSettings(): unknown {
  const saved = localStorage.getItem(SETTINGS_STORAGE_KEY)
  if (!saved) return undefined
  return JSON.parse(saved)
}

/**
 * 写入设置快照。写入错误向上抛给调用方，由 store 统一记录。
 */
export function persistSettings(settings: Settings): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}
