import { computed, ref } from 'vue'
import type { Ref } from 'vue'

export type SortKey = 'index' | 'statusCode' | 'length' | 'durationMs'

export type ColumnKind =
  | 'index'
  | 'payloads'
  | 'status'
  | 'length'
  | 'duration'
  | 'hits'
  | 'match'
  | 'extract'
  | 'error'

export interface ColumnDef {
  key: string
  label: string
  width: string
  sortable?: SortKey
  kind: ColumnKind
  matchIndex?: number
  extractIndex?: number
}

const STORAGE_KEY = 'dingdong_intruder_columns'

const BASE_COLUMNS: ColumnDef[] = [
  { key: 'index', label: '#', width: '56px', sortable: 'index', kind: 'index' },
  { key: 'payloads', label: 'Payload', width: 'minmax(120px, 1fr)', kind: 'payloads' },
  { key: 'status', label: '状态', width: '72px', sortable: 'statusCode', kind: 'status' },
  { key: 'length', label: '长度', width: '72px', sortable: 'length', kind: 'length' },
  { key: 'duration', label: '耗时', width: '72px', sortable: 'durationMs', kind: 'duration' },
  { key: 'hits', label: '反射', width: '64px', kind: 'hits' },
  { key: 'error', label: '错误', width: 'minmax(80px, auto)', kind: 'error' }
]

/** 常驻列（不可隐藏）。 */
const PINNED_KEYS = new Set(['index', 'payloads', 'status'])

function loadHidden(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, boolean>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export interface UseColumnsOptions {
  matchNames: Ref<string[]>
  extractNames: Ref<string[]>
  showPayloadHits: Ref<boolean>
}

export function useIntruderColumns(options: UseColumnsOptions) {
  const hidden = ref<Record<string, boolean>>(loadHidden())

  const columns = computed<ColumnDef[]>(() => {
    const defs: ColumnDef[] = [
      BASE_COLUMNS[0],
      BASE_COLUMNS[1],
      BASE_COLUMNS[2],
      BASE_COLUMNS[3],
      BASE_COLUMNS[4]
    ]
    options.matchNames.value.forEach((name, index) => {
      defs.push({
        key: `match:${index}`,
        label: name,
        width: 'minmax(56px, max-content)',
        kind: 'match',
        matchIndex: index
      })
    })
    if (options.showPayloadHits.value) defs.push(BASE_COLUMNS[5])
    options.extractNames.value.forEach((name, index) => {
      defs.push({
        key: `extract:${index}`,
        label: name,
        width: '110px',
        kind: 'extract',
        extractIndex: index
      })
    })
    defs.push(BASE_COLUMNS[6])
    return defs
  })

  const visibleColumns = computed(() => columns.value.filter((column) => !hidden.value[column.key]))

  const gridTemplateColumns = computed(() =>
    visibleColumns.value.map((column) => column.width).join(' ')
  )

  const hasHidden = computed(() =>
    columns.value.some((column) => hidden.value[column.key] && !PINNED_KEYS.has(column.key))
  )

  function isVisible(key: string): boolean {
    return !hidden.value[key]
  }

  function canToggle(key: string): boolean {
    return !PINNED_KEYS.has(key)
  }

  function toggle(key: string): void {
    if (!canToggle(key)) return
    hidden.value = { ...hidden.value, [key]: !hidden.value[key] }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hidden.value))
    } catch {
      // 忽略持久化失败
    }
  }

  return { columns, visibleColumns, gridTemplateColumns, hasHidden, isVisible, canToggle, toggle }
}
