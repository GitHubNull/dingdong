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

// 智能列宽分配算法 - 优化以显示更多字段
export function getColumnsForWidth(availableWidth: number, _compact: boolean = false): {
  columns: ColumnDefinition[],
  totalWidth: number,
  mode: 'core' | 'important' | 'secondary' | 'auxiliary' | 'full'
} {
  const coreColumns = REQUEST_COLUMNS.filter(col => col.priority === 'core')
  const importantColumns = REQUEST_COLUMNS.filter(col => col.priority === 'important')
  const secondaryColumns = REQUEST_COLUMNS.filter(col => col.priority === 'secondary')
  const auxiliaryColumns = REQUEST_COLUMNS.filter(col => col.priority === 'auxiliary')
  
  // 计算每个级别的宽度 - 使用紧凑宽度以显示更多字段
  const coreWidth = coreColumns.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
  const importantWidth = importantColumns.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
  const secondaryWidth = secondaryColumns.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
  const auxiliaryWidth = auxiliaryColumns.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
  
  // 减少额外宽度以节省空间
  const extraWidth = 80 // 选择框(40px) + 边距(40px)
  
  let selectedColumns: ColumnDefinition[] = []
  let totalWidth = extraWidth
  let mode: 'core' | 'important' | 'secondary' | 'auxiliary' | 'full' = 'core'
  
  console.log('🧠 智能列宽分配调试:', {
    availableWidth,
    extraWidth,
    coreWidth,
    importantWidth,
    secondaryWidth,
    auxiliaryWidth,
    totalWidthNeeded: extraWidth + coreWidth + importantWidth + secondaryWidth + auxiliaryWidth
  })
  
  // 确保至少显示核心字段
  selectedColumns = [...coreColumns]
  totalWidth += coreWidth
  mode = 'core'
  
  // 更激进的策略：只要有足够空间就添加下一级字段
  if (availableWidth >= totalWidth + importantWidth * 0.8) { // 允许80%的重要字段宽度
    selectedColumns = [...selectedColumns, ...importantColumns]
    totalWidth += importantWidth
    mode = 'important'
    
    if (availableWidth >= totalWidth + secondaryWidth * 0.7) { // 允许70%的次要字段宽度
      selectedColumns = [...selectedColumns, ...secondaryColumns]
      totalWidth += secondaryWidth
      mode = 'secondary'
      
      if (availableWidth >= totalWidth + auxiliaryWidth * 0.6) { // 允许60%的辅助字段宽度
        selectedColumns = [...selectedColumns, ...auxiliaryColumns]
        totalWidth += auxiliaryWidth
        mode = 'auxiliary'
      }
    }
  }
  
  // 对于宽屏（>1200px），强制显示所有20个字段
  if (availableWidth >= 1200) {
    selectedColumns = [...REQUEST_COLUMNS]
    totalWidth = extraWidth + REQUEST_COLUMNS.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
    mode = 'auxiliary'
    console.log('🖥️ 宽屏模式: 显示所有字段')
  }
  
  // 对于中等屏幕（>800px），至少显示到次要字段
  else if (availableWidth >= 800 && mode === 'core') {
    selectedColumns = [...coreColumns, ...importantColumns, ...secondaryColumns.slice(0, 3)] // 取前3个次要字段
    totalWidth = extraWidth + selectedColumns.reduce((sum, col) => sum + (col.compactWidth || col.width), 0)
    mode = 'secondary'
    console.log('📱 中屏模式: 显示到部分次要字段')
  }
  
  console.log('🎯 最终选择字段:', {
    mode,
    columnCount: selectedColumns.length,
    totalWidth,
    selectedKeys: selectedColumns.map(col => col.key)
  })
  
  return {
    columns: selectedColumns,
    totalWidth,
    mode: mode
  }
}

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
