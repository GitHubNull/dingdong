import { ref, watch } from 'vue'

import type { ResourcePool } from '@/services/api'

const STORAGE_KEY = 'dingdong_intruder_pools'

export interface PoolPreset extends ResourcePool {
  id: string
  name: string
}

export function defaultPoolPreset(name = '默认池'): PoolPreset {
  return {
    id: '',
    name,
    concurrency: 4,
    delayMs: 0,
    delayMode: 'fixed',
    incrementStepMs: 100,
    autoThrottle: false,
    throttleStatuses: [429, 503]
  }
}

function loadPresets(): PoolPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as PoolPreset[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((preset) => preset && typeof preset.id === 'string' && preset.id)
  } catch {
    return []
  }
}

const presets = ref<PoolPreset[]>(loadPresets())
let seq = presets.value.reduce((max, preset) => {
  const numeric = Number(preset.id.replace(/\D/g, ''))
  return Number.isFinite(numeric) ? Math.max(max, numeric) : max
}, 0)

watch(
  presets,
  () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(presets.value))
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
  if (!preset.name.trim()) preset.name = `池 ${seq}`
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

export function useIntruderResourcePools() {
  return { presets, addPreset, updatePreset, removePreset, presetToPool }
}
