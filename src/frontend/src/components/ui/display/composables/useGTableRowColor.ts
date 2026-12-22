const BUILTIN_ROW_COLOR_CLASSES: Record<string, string> = {
  '#ff4444': 'bg-red-50 border-l-4 border-red-400',
  '#44ff44': 'bg-green-50 border-l-4 border-green-400',
  '#4444ff': 'bg-blue-50 border-l-4 border-blue-400',
  '#ffff44': 'bg-yellow-50 border-l-4 border-yellow-400'
}

const BUILTIN_ROW_COLORS = new Set(Object.keys(BUILTIN_ROW_COLOR_CLASSES))

const EMPTY_ROW_STYLE: Record<string, string> = {}

export function useGTableRowColor() {
  // 行颜色标记样式（热路径：每次渲染逐行调用，不得打印日志或做重分配）
  const getRowColorClass = (record: any): string => {
    if (!record || !record.color) return ''
    return BUILTIN_ROW_COLOR_CLASSES[record.color] || ''
  }

  const getRowColorStyle = (record: any): Record<string, string> => {
    if (!record || !record.color) return EMPTY_ROW_STYLE
    if (BUILTIN_ROW_COLORS.has(record.color)) return EMPTY_ROW_STYLE
    // 自定义颜色：内联背景（20% 透明度）与左侧色条
    return {
      backgroundColor: `${record.color}20`,
      borderLeft: `4px solid ${record.color}`
    }
  }

  return {
    getRowColorClass,
    getRowColorStyle
  }
}
