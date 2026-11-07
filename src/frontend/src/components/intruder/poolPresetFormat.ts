import type { DelayMode, ResourcePool } from '@/services/api'

export const DELAY_MODE_OPTIONS: Array<{ value: DelayMode; label: string; short: string }> = [
  { value: 'fixed', label: 'Fixed delay（固定延迟）', short: '固定' },
  { value: 'random', label: 'Random delay（0 至延迟值随机）', short: '随机' },
  { value: 'increment', label: 'Increment delay（逐请求递增）', short: '递增' }
]

export const MAX_POOL_CONCURRENCY = 32
export const MAX_POOL_DELAY_MS = 60_000
export const MAX_POOL_NAME_LENGTH = 64
export const DEFAULT_THROTTLE_STATUSES = [429, 503]

export interface PoolPresetDraft {
  name: string
  concurrency: number
  delayMs: number
  delayMode: DelayMode
  incrementStepMs: number
  autoThrottle: boolean
  throttleStatuses: number[]
}

export interface PoolPresetErrors {
  name?: string
  concurrency?: string
  delayMs?: string
  incrementStepMs?: string
  throttleStatuses?: string
}

export function delayModeLabel(mode?: DelayMode): string {
  return DELAY_MODE_OPTIONS.find((option) => option.value === (mode ?? 'fixed'))?.label ?? '固定延迟'
}

export function delayModeShort(mode?: DelayMode): string {
  return DELAY_MODE_OPTIONS.find((option) => option.value === (mode ?? 'fixed'))?.short ?? '固定'
}

export function createPresetDraft(name = '默认池'): PoolPresetDraft {
  return {
    name,
    concurrency: 4,
    delayMs: 0,
    delayMode: 'fixed',
    incrementStepMs: 100,
    autoThrottle: false,
    throttleStatuses: [...DEFAULT_THROTTLE_STATUSES]
  }
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.max(min, Math.min(max, Math.trunc(numeric)))
}

export function normalizeStatusInput(text: string): number | null {
  const value = Number(text.trim())
  if (!Number.isInteger(value) || value < 100 || value > 599) return null
  return value
}

export function addStatus(statuses: number[], status: number): number[] {
  return statuses.includes(status) ? statuses : [...statuses, status]
}

export function removeStatus(statuses: number[], index: number): number[] {
  return statuses.filter((_, current) => current !== index)
}

export function validatePresetDraft(draft: PoolPresetDraft): PoolPresetErrors {
  const errors: PoolPresetErrors = {}
  const name = draft.name.trim()
  if (!name) {
    errors.name = '名称不能为空'
  } else if (name.length > MAX_POOL_NAME_LENGTH) {
    errors.name = `名称不能超过 ${MAX_POOL_NAME_LENGTH} 个字符`
  }
  if (!Number.isInteger(draft.concurrency) || draft.concurrency < 1 || draft.concurrency > MAX_POOL_CONCURRENCY) {
    errors.concurrency = `并发线程需为 1–${MAX_POOL_CONCURRENCY} 的整数`
  }
  if (!Number.isInteger(draft.delayMs) || draft.delayMs < 0 || draft.delayMs > MAX_POOL_DELAY_MS) {
    errors.delayMs = `延迟需为 0–${MAX_POOL_DELAY_MS} 的整数（ms）`
  }
  if (draft.delayMode === 'increment') {
    if (
      !Number.isInteger(draft.incrementStepMs) ||
      draft.incrementStepMs < 1 ||
      draft.incrementStepMs > MAX_POOL_DELAY_MS
    ) {
      errors.incrementStepMs = `递增步长需为 1–${MAX_POOL_DELAY_MS} 的整数（ms）`
    }
  }
  if (draft.autoThrottle) {
    if (draft.throttleStatuses.length === 0) {
      errors.throttleStatuses = '自动节流至少需要一个状态码'
    } else if (draft.throttleStatuses.some((status) => !Number.isInteger(status) || status < 100 || status > 599)) {
      errors.throttleStatuses = '状态码需为 100–599 的整数'
    }
  }
  return errors
}

export function hasPresetErrors(errors: PoolPresetErrors): boolean {
  return Object.keys(errors).length > 0
}

export function poolSummary(pool: ResourcePool): string {
  const parts = [
    `并发 ${pool.concurrency}`,
    `延迟 ${pool.delayMs ?? 0}ms（${delayModeShort(pool.delayMode)}）`
  ]
  if (pool.delayMode === 'increment') parts.push(`步长 ${pool.incrementStepMs ?? 100}ms`)
  if (pool.autoThrottle) parts.push('自动节流')
  return parts.join(' · ')
}
