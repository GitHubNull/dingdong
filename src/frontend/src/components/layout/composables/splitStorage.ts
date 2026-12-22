/**
 * 分栏比例持久化：新键为单轴单键（数值字符串，百分比 0–100）；
 * 旧键 `dingdong_*_layout` 为双轴共享 JSON（{ leftWidth, topHeight }），首次挂载时迁移并清理。
 */

export type LegacySplitField = 'leftWidth' | 'topHeight'

export interface SplitRange {
  minPercent: number
  maxPercent: number
}

export interface AppSplitterStorageOptions extends SplitRange {
  defaultSplit: number
  persistentKey?: string
  legacyKey?: string
  legacyField?: LegacySplitField
  /** 旧键由两个分栏共享（双轴）：仅移除已迁移字段，保留其余字段给另一个分栏 */
  legacyShared?: boolean
}

export function clampPercent(value: number, minPercent: number, maxPercent: number): number {
  const min = Math.min(minPercent, maxPercent)
  const max = Math.max(minPercent, maxPercent)
  return Math.min(max, Math.max(min, value))
}

function isValidPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

function readJsonRecord(key: string): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function readPersistedSplit(key: string, range: SplitRange): number | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null || !raw.trim()) return null
    const value = Number(raw)
    if (!Number.isFinite(value) || value < 0 || value > 100) return null
    return clampPercent(value, range.minPercent, range.maxPercent)
  } catch {
    return null
  }
}

export function writePersistedSplit(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(Math.round(value * 100) / 100))
  } catch {
    // 存储满时忽略持久化失败
  }
}

/** 旧键读取 + 迁移：成功则写新键并清理旧键（共享旧键时保留另一轴字段）。 */
export function migrateLegacySplit(
  options: AppSplitterStorageOptions & { persistentKey: string; legacyKey: string; legacyField: LegacySplitField }
): number | null {
  const { legacyKey, legacyField, legacyShared, persistentKey, minPercent, maxPercent } = options
  const record = readJsonRecord(legacyKey)
  if (!record) return null
  const value = record[legacyField]
  // 与旧逻辑一致：超出配置范围的旧值视为无效，回退默认比例
  if (!isValidPercent(value) || value < minPercent || value > maxPercent) return null
  writePersistedSplit(persistentKey, value)
  try {
    if (legacyShared) {
      const rest: Record<string, unknown> = { ...record }
      delete rest[legacyField]
      if (Object.keys(rest).length > 0) localStorage.setItem(legacyKey, JSON.stringify(rest))
      else localStorage.removeItem(legacyKey)
    } else {
      localStorage.removeItem(legacyKey)
    }
  } catch {
    // 清理旧键失败不影响迁移结果
  }
  return value
}

export function resolveInitialSplit(options: AppSplitterStorageOptions): number {
  const { persistentKey, legacyKey, defaultSplit, minPercent, maxPercent } = options
  if (persistentKey) {
    const stored = readPersistedSplit(persistentKey, { minPercent, maxPercent })
    if (stored !== null) return stored
  }
  if (legacyKey) {
    const legacyField: LegacySplitField = options.legacyField ?? 'leftWidth'
    if (persistentKey) {
      const migrated = migrateLegacySplit({ ...options, persistentKey, legacyKey, legacyField })
      if (migrated !== null) return migrated
    } else {
      const record = readJsonRecord(legacyKey)
      const value = record?.[legacyField]
      if (isValidPercent(value) && value >= minPercent && value <= maxPercent) return value
    }
  }
  return clampPercent(defaultSplit, minPercent, maxPercent)
}
