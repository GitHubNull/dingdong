import type { ColumnDefinition } from './columnTypes'
import { REQUIRED_COLUMNS } from './columnTypes'
import { REQUEST_COLUMNS } from './columnData'

export function getColumnStats() {
  return {
    totalColumns: REQUEST_COLUMNS.length,
    requiredColumns: REQUIRED_COLUMNS.length,
    allColumnKeys: REQUEST_COLUMNS.map(col => col.key),
    requiredColumnKeys: REQUIRED_COLUMNS,
    missingRequired: REQUIRED_COLUMNS.filter(key => !REQUEST_COLUMNS.find(col => col.key === key))
  }
}

export type WidthMode = 'minimal' | 'compact' | 'standard' | 'extended' | 'full'

// 获取冻结列
export function getFrozenColumns(): ColumnDefinition[] {
  return REQUEST_COLUMNS.filter(col => col.frozen)
}

// 获取非冻结列
export function getNonFrozenColumns(): ColumnDefinition[] {
  return REQUEST_COLUMNS.filter(col => !col.frozen)
}

export function getVisibleColumns(mode: WidthMode): ColumnDefinition[] {
  const modeOrder = ['minimal', 'compact', 'standard', 'extended', 'full']
  const currentIndex = modeOrder.indexOf(mode)
  
  return REQUEST_COLUMNS.filter(col => {
    const colIndex = modeOrder.indexOf(col.visibility)
    return colIndex <= currentIndex
  })
}

export const DEFAULT_URL_COLUMN_WIDTH =
  REQUEST_COLUMNS.find(col => col.key === 'url')?.width ?? 250

export function getUrlCharLimit(width?: number): number {
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= DEFAULT_URL_COLUMN_WIDTH) {
    return 16
  }
  return 16 + Math.floor((width - DEFAULT_URL_COLUMN_WIDTH) / 8)
}

export function truncateForDisplay(value: string | undefined, maxChars: number): string {
  if (!value) return '-'
  return value.length > maxChars ? `${value.slice(0, maxChars)}...` : value
}
