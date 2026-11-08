import { i18n } from '@/i18n'
import type { DelayMode, ResourcePool } from '@/services/api'

const DELAY_MODE_KEYS: Record<DelayMode, { label: string; short: string }> = {
  fixed: { label: 'intruder.poolFormat.delayFixed', short: 'intruder.poolFormat.fixedShort' },
  random: { label: 'intruder.poolFormat.delayRandom', short: 'intruder.poolFormat.randomShort' },
  increment: { label: 'intruder.poolFormat.delayIncrement', short: 'intruder.poolFormat.incrementShort' }
}

export function delayModeOptions(): Array<{ value: DelayMode; label: string }> {
  const t = i18n.global.t
  return (Object.keys(DELAY_MODE_KEYS) as DelayMode[]).map(value => ({
    value,
    label: t(DELAY_MODE_KEYS[value].label)
  }))
}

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
  const t = i18n.global.t
  return t(DELAY_MODE_KEYS[mode ?? 'fixed']?.label ?? 'intruder.poolFormat.delayModeFallback')
}

export function delayModeShort(mode?: DelayMode): string {
  const t = i18n.global.t
  return t(DELAY_MODE_KEYS[mode ?? 'fixed']?.short ?? 'intruder.poolFormat.fixedShort')
}

export function createPresetDraft(name?: string): PoolPresetDraft {
  return {
    name: name ?? i18n.global.t('intruder.poolDialog.defaultName'),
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
  const t = i18n.global.t
  const errors: PoolPresetErrors = {}
  const name = draft.name.trim()
  if (!name) {
    errors.name = t('intruder.poolFormat.errNameRequired')
  } else if (name.length > MAX_POOL_NAME_LENGTH) {
    errors.name = t('intruder.poolFormat.errNameTooLong', { max: MAX_POOL_NAME_LENGTH })
  }
  if (!Number.isInteger(draft.concurrency) || draft.concurrency < 1 || draft.concurrency > MAX_POOL_CONCURRENCY) {
    errors.concurrency = t('intruder.poolFormat.errConcurrency', { max: MAX_POOL_CONCURRENCY })
  }
  if (!Number.isInteger(draft.delayMs) || draft.delayMs < 0 || draft.delayMs > MAX_POOL_DELAY_MS) {
    errors.delayMs = t('intruder.poolFormat.errDelayMs', { max: MAX_POOL_DELAY_MS })
  }
  if (draft.delayMode === 'increment') {
    if (
      !Number.isInteger(draft.incrementStepMs) ||
      draft.incrementStepMs < 1 ||
      draft.incrementStepMs > MAX_POOL_DELAY_MS
    ) {
      errors.incrementStepMs = t('intruder.poolFormat.errIncrementStep', { max: MAX_POOL_DELAY_MS })
    }
  }
  if (draft.autoThrottle) {
    if (draft.throttleStatuses.length === 0) {
      errors.throttleStatuses = t('intruder.poolFormat.errThrottleRequired')
    } else if (draft.throttleStatuses.some((status) => !Number.isInteger(status) || status < 100 || status > 599)) {
      errors.throttleStatuses = t('intruder.poolFormat.errThrottleStatus')
    }
  }
  return errors
}

export function hasPresetErrors(errors: PoolPresetErrors): boolean {
  return Object.keys(errors).length > 0
}

export function poolSummary(pool: ResourcePool): string {
  const t = i18n.global.t
  const parts = [
    t('intruder.poolFormat.summaryConcurrency', { threads: pool.concurrency }),
    t('intruder.poolFormat.summaryDelay', { ms: pool.delayMs ?? 0, mode: delayModeShort(pool.delayMode) })
  ]
  if (pool.delayMode === 'increment') {
    parts.push(t('intruder.poolFormat.summaryStep', { ms: pool.incrementStepMs ?? 100 }))
  }
  if (pool.autoThrottle) parts.push(t('intruder.poolFormat.autoThrottle'))
  return parts.join(' · ')
}
