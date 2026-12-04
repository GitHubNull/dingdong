import { reactive, watch } from 'vue'

export type FilterPanelState = 'collapsed' | 'inline' | 'floating'

export interface FilterPanelPref {
  state: FilterPanelState
  x: number
  y: number
  width: number
  height: number
}

export type FilterPanelSurface = 'httpHistory' | 'traffic'

const STORAGE_KEY = 'dd-filter-panel-prefs'
const VALID_STATES: FilterPanelState[] = ['collapsed', 'inline', 'floating']

const DEFAULT_PREFS: Record<FilterPanelSurface, FilterPanelPref> = {
  httpHistory: { state: 'collapsed', x: 120, y: 96, width: 760, height: 220 },
  traffic: { state: 'collapsed', x: 120, y: 96, width: 760, height: 220 }
}

function sanitize(value: unknown): FilterPanelPref | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (!VALID_STATES.includes(raw.state as FilterPanelState)) return null
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  return {
    state: raw.state as FilterPanelState,
    x: num(raw.x, 120),
    y: num(raw.y, 96),
    width: num(raw.width, 760),
    height: num(raw.height, 220)
  }
}

function load(): Record<FilterPanelSurface, FilterPanelPref> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_PREFS)
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      httpHistory: sanitize(parsed.httpHistory) ?? { ...DEFAULT_PREFS.httpHistory },
      traffic: sanitize(parsed.traffic) ?? { ...DEFAULT_PREFS.traffic }
    }
  } catch {
    return structuredClone(DEFAULT_PREFS)
  }
}

const prefs = reactive<Record<FilterPanelSurface, FilterPanelPref>>(load())

watch(
  prefs,
  value => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // 隐私模式等写不进去时静默降级为仅内存
    }
  },
  { deep: true }
)

export function filterPanelPref(surface: FilterPanelSurface): FilterPanelPref {
  return prefs[surface]
}

export function setFilterPanelState(surface: FilterPanelSurface, state: FilterPanelState): void {
  prefs[surface].state = state
}
