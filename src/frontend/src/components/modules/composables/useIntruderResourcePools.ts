import { computed, ref, watch } from 'vue'

import type { ResourcePool } from '@/services/api'

import { i18n } from '@/i18n'
import {
  POOL_STORAGE_KEY,
  defaultPoolPreset,
  parsePoolStorage,
  serializePoolStorage,
  type PoolPreset
} from '@/components/intruder/intruderPoolStorage'

export type { PoolPreset }
export { defaultPoolPreset }

function loadInitial() {
  try {
    return parsePoolStorage(localStorage.getItem(POOL_STORAGE_KEY))
  } catch {
    return parsePoolStorage(null)
  }
}

const initial = loadInitial()
const presets = ref<PoolPreset[]>(initial.presets)
const activeId = ref<string | null>(initial.activeId)
let seq = presets.value.reduce((max, preset) => {
  const numeric = Number(preset.id.replace(/\D/g, ''))
  return Number.isFinite(numeric) ? Math.max(max, numeric) : max
}, 0)

watch(
  [presets, activeId],
  () => {
    try {
      localStorage.setItem(
        POOL_STORAGE_KEY,
        serializePoolStorage({
          version: 2,
          activeId: activeId.value,
          presets: presets.value
        })
      )
    } catch {
      // 存储满时忽略持久化失败
    }
  },
  { deep: true }
)

function nextId(): string {
  seq += 1
  return `pool-${seq}`
}

function createPreset(patch: Partial<PoolPreset> = {}): PoolPreset {
  const preset = { ...defaultPoolPreset(), ...patch }
  preset.id = nextId()
  if (!preset.name.trim()) preset.name = i18n.global.t('intruder.poolFallback', { seq })
  return preset
}

function addPreset(patch: Partial<PoolPreset> = {}): PoolPreset {
  const preset = createPreset(patch)
  presets.value = [...presets.value, preset]
  return preset
}

function updatePreset(id: string, patch: Partial<PoolPreset>): void {
  presets.value = presets.value.map((preset) =>
    preset.id === id ? { ...preset, ...patch, id } : preset
  )
}

function removePreset(id: string): void {
  presets.value = presets.value.filter((preset) => preset.id !== id)
  if (activeId.value === id) activeId.value = null
}

/** 启用互斥：同一时刻最多一个预设作为当前攻击池。 */
function setActive(id: string | null): void {
  activeId.value = id && presets.value.some((preset) => preset.id === id) ? id : null
}

/** 将预设应用到攻击资源池配置（剥离 id，保持后端契约字段）。 */
function presetToPool(preset: PoolPreset): ResourcePool {
  return {
    name: preset.name,
    concurrency: preset.concurrency,
    delayMs: preset.delayMs,
    delayMode: preset.delayMode,
    incrementStepMs: preset.incrementStepMs,
    autoThrottle: preset.autoThrottle,
    throttleStatuses: preset.throttleStatuses
  }
}

const activePreset = computed(
  () => presets.value.find((preset) => preset.id === activeId.value) ?? null
)

export function useIntruderResourcePools() {
  return {
    presets,
    activeId,
    activePreset,
    setActive,
    addPreset,
    updatePreset,
    removePreset,
    presetToPool
  }
}
