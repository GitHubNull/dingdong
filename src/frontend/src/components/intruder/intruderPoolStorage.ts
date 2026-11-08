import { i18n } from '@/i18n'
import type { DelayMode, ResourcePool } from '@/services/api'

import {
  DEFAULT_THROTTLE_STATUSES,
  MAX_POOL_CONCURRENCY,
  MAX_POOL_DELAY_MS,
  MAX_POOL_NAME_LENGTH,
  clampInt
} from './poolPresetFormat'

export const POOL_STORAGE_KEY = 'dingdong_intruder_pools'

export interface PoolPreset extends ResourcePool {
  id: string
  name: string
}

export interface PoolStorageState {
  version: 2
  activeId: string | null
  presets: PoolPreset[]
}

export function defaultPoolPreset(name?: string): PoolPreset {
  return {
    id: '',
    name: name ?? i18n.global.t('intruder.poolStorage.defaultName'),
    concurrency: 4,
    delayMs: 0,
    delayMode: 'fixed',
    incrementStepMs: 100,
    autoThrottle: false,
    throttleStatuses: [...DEFAULT_THROTTLE_STATUSES]
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function sanitizeStatuses(value: unknown): number[] {
  if (!Array.isArray(value)) return [...DEFAULT_THROTTLE_STATUSES]
  const statuses = value
    .map((item) => Number(item))
    .filter((status) => Number.isInteger(status) && status >= 100 && status <= 599)
  return [...new Set(statuses)]
}

export function sanitizePoolPreset(raw: unknown): PoolPreset | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = typeof record.id === 'string' ? record.id : ''
  if (!id) return null
  const rawName = typeof record.name === 'string' ? record.name.trim() : ''
  const rawMode = record.delayMode
  const delayMode: DelayMode =
    rawMode === 'random' || rawMode === 'increment' ? rawMode : 'fixed'
  return {
    id,
    name: (rawName || i18n.global.t('intruder.poolStorage.fallbackName')).slice(0, MAX_POOL_NAME_LENGTH),
    concurrency: clampInt(record.concurrency, 1, MAX_POOL_CONCURRENCY, 4),
    delayMs: clampInt(record.delayMs, 0, MAX_POOL_DELAY_MS, 0),
    delayMode,
    incrementStepMs: clampInt(record.incrementStepMs, 1, MAX_POOL_DELAY_MS, 100),
    autoThrottle: record.autoThrottle === true,
    throttleStatuses: sanitizeStatuses(record.throttleStatuses)
  }
}

function buildState(rawPresets: unknown[], activeId: string | null): PoolStorageState {
  const presets: PoolPreset[] = []
  const seen = new Set<string>()
  for (const raw of rawPresets) {
    const preset = sanitizePoolPreset(raw)
    if (!preset || seen.has(preset.id)) continue
    seen.add(preset.id)
    presets.push(preset)
  }
  return {
    version: 2,
    activeId: activeId && seen.has(activeId) ? activeId : null,
    presets
  }
}

/** 读取 v2 对象；兼容旧版裸数组（activeId 为空）。 */
export function parsePoolStorage(raw: string | null): PoolStorageState {
  if (!raw) return buildState([], null)
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return buildState([], null)
  }
  if (Array.isArray(parsed)) return buildState(parsed, null)
  const record = asRecord(parsed)
  if (!record || !Array.isArray(record.presets)) return buildState([], null)
  const activeId = typeof record.activeId === 'string' ? record.activeId : null
  return buildState(record.presets, activeId)
}

export function serializePoolStorage(state: PoolStorageState): string {
  return JSON.stringify({
    version: 2,
    activeId: state.activeId,
    presets: state.presets
  })
}
