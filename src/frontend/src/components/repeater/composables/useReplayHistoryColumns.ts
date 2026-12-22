import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  HISTORY_WIDTH_MODE_DESCRIPTIONS,
  REPLAY_HISTORY_COLUMNS,
  REQUIRED_HISTORY_COLUMNS,
  type HistoryWidthMode,
  type ReplayHistoryColumn
} from '../config/replayHistoryColumns'

const STORAGE_KEYS = {
  visibleColumns: 'repeater.history.visibleColumns',
  displayMode: 'repeater.history.displayMode',
  legacyColumnOrder: 'repeater.history.columnOrder',
  legacyColumnWidths: 'repeater.history.columnWidths'
} as const

const WIDTH_MODES: HistoryWidthMode[] = ['minimal', 'compact', 'standard', 'extended', 'full']
const COLUMN_KEYS = REPLAY_HISTORY_COLUMNS.map(col => col.key)

function toSortTime(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value)
  }
  const parsed = Date.parse(String(value ?? ''))
  return Number.isNaN(parsed) ? 0 : parsed
}

/** 仅排序用的归一化取值（时间→epoch、数值/布尔→数字、文本→字符串）。 */
const SORT_VALUES: Record<string, (_record: any) => unknown> = {
  method: (record) => String(record.method ?? ''),
  url: (record) => String(record.url ?? ''),
  statusCode: (record) => Number(record.statusCode ?? 0),
  duration: (record) => Number(record.duration ?? 0),
  replayTime: (record) => toSortTime(record.replayTime),
  success: (record) => (record.success ? 1 : 0),
  responseSize: (record) => Number(record.responseSize ?? 0)
}

function defaultVisibleColumns(): Record<string, boolean> {
  const visible: Record<string, boolean> = {}
  REPLAY_HISTORY_COLUMNS.forEach(col => {
    visible[col.key] = true
  })
  REQUIRED_HISTORY_COLUMNS.forEach(key => {
    visible[key] = true
  })
  return visible
}

export function useReplayHistoryColumns() {
  const { t } = useI18n()
  const showColumnConfig = ref(false)
  const currentWidthMode = ref<HistoryWidthMode>('standard')
  const localVisibleColumns = ref<Record<string, boolean>>(defaultVisibleColumns())
  const columnOrder = ref<string[]>([...COLUMN_KEYS])

  const localizedColumns = computed(() =>
    REPLAY_HISTORY_COLUMNS.map(col => ({ ...col, label: t(`repeater.historyCols.${col.key}`) }))
  )

  const localizedModeDescriptions = computed<Record<string, { label: string; description: string }>>(() =>
    Object.fromEntries(
      (Object.keys(HISTORY_WIDTH_MODE_DESCRIPTIONS) as HistoryWidthMode[]).map(mode => [
        mode,
        {
          label: t(`repeater.historyWidthModes.${mode}.label`),
          description: t(`repeater.historyWidthModes.${mode}.description`)
        }
      ])
    )
  )

  const visibleColumnList = computed(() => {
    const columnMap = new Map(REPLAY_HISTORY_COLUMNS.map(col => [col.key, col]))
    return columnOrder.value
      .map(key => columnMap.get(key))
      .filter((col): col is ReplayHistoryColumn => Boolean(col))
      .filter(col => localVisibleColumns.value[col.key] !== false)
      .map(col => ({
        key: col.key,
        title: t(`repeater.historyCols.${col.key}`),
        width: `${col.width}px`,
        sortable: col.sortable,
        sortValue: SORT_VALUES[col.key]
      }))
  })

  const saveVisibleColumns = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.visibleColumns, JSON.stringify(localVisibleColumns.value))
    } catch (error) {
      console.warn('保存重放历史列可见性失败:', error)
    }
  }

  const saveDisplayMode = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.displayMode, currentWidthMode.value)
    } catch (error) {
      console.warn('保存重放历史列显示模式失败:', error)
    }
  }

  const updateVisibleColumns = (visibleColumns: Record<string, boolean>) => {
    const safeVisibleColumns = { ...visibleColumns }
    REQUIRED_HISTORY_COLUMNS.forEach(key => {
      safeVisibleColumns[key] = true
    })
    localVisibleColumns.value = safeVisibleColumns
    saveVisibleColumns()
  }

  const updateDisplayMode = (mode: string) => {
    if (!WIDTH_MODES.includes(mode as HistoryWidthMode)) return
    currentWidthMode.value = mode as HistoryWidthMode
    saveDisplayMode()
  }

  const resetColumnConfiguration = () => {
    try {
      Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key))
    } catch (error) {
      console.warn('清空重放历史列配置失败:', error)
    }
    localVisibleColumns.value = defaultVisibleColumns()
    currentWidthMode.value = 'standard'
  }

  const openColumnConfig = () => {
    showColumnConfig.value = true
  }

  const loadConfiguration = () => {
    try {
      const savedVisible = localStorage.getItem(STORAGE_KEYS.visibleColumns)
      if (savedVisible) {
        const parsedVisible = JSON.parse(savedVisible)
        if (typeof parsedVisible === 'object' && parsedVisible !== null) {
          localVisibleColumns.value = { ...localVisibleColumns.value, ...parsedVisible }
          REQUIRED_HISTORY_COLUMNS.forEach(key => {
            localVisibleColumns.value[key] = true
          })
        }
      }

      const savedMode = localStorage.getItem(STORAGE_KEYS.displayMode)
      if (savedMode && WIDTH_MODES.includes(savedMode as HistoryWidthMode)) {
        currentWidthMode.value = savedMode as HistoryWidthMode
      }
    } catch (error) {
      console.warn('加载重放历史列配置失败:', error)
    }
  }

  onMounted(() => {
    loadConfiguration()
  })

  return {
    showColumnConfig,
    currentWidthMode,
    localVisibleColumns,
    columnOrder,
    visibleColumnList,
    localizedColumns,
    localizedModeDescriptions,
    updateVisibleColumns,
    updateDisplayMode,
    resetColumnConfiguration,
    openColumnConfig
  }
}
