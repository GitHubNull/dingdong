/**
 * 重放器历史记录列表的列定义配置
 * 专门针对重放历史记录的字段和特性进行优化
 */

export interface ReplayHistoryColumn {
  key: string
  label: string
  width: number
  minWidth: number
  sortable: boolean
  resizable: boolean
  visibility: 'minimal' | 'compact' | 'standard' | 'extended' | 'full'
  className: string
}

export type HistoryWidthMode = 'minimal' | 'compact' | 'standard' | 'extended' | 'full'

// 重放历史列表的列定义
export const REPLAY_HISTORY_COLUMNS: ReplayHistoryColumn[] = [
  {
    key: 'displayIndex',
    label: '显示序号',
    width: 70,
    minWidth: 50,
    sortable: false,
    resizable: true,
    visibility: 'minimal',
    className: 'index-cell'
  },
  {
    key: 'method',
    label: '方法',
    width: 70,
    minWidth: 50,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'method-cell'
  },
  {
    key: 'url',
    label: 'URL',
    width: 200,
    minWidth: 150,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'url-cell'
  },
  {
    key: 'statusCode',
    label: '状态',
    width: 70,
    minWidth: 50,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'status-cell'
  },
  {
    key: 'duration',
    label: '耗时',
    width: 80,
    minWidth: 60,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'duration-cell'
  },
  {
    key: 'replayTime',
    label: '重放时间',
    width: 100,
    minWidth: 80,
    sortable: true,
    resizable: true,
    visibility: 'compact',
    className: 'time-cell'
  },
  {
    key: 'success',
    label: '成功',
    width: 60,
    minWidth: 50,
    sortable: true,
    resizable: true,
    visibility: 'standard',
    className: 'success-cell'
  },
  {
    key: 'requestSize',
    label: '请求大小',
    width: 90,
    minWidth: 70,
    sortable: true,
    resizable: true,
    visibility: 'extended',
    className: 'request-size-cell'
  },
  {
    key: 'responseSize',
    label: '响应大小',
    width: 90,
    minWidth: 70,
    sortable: true,
    resizable: true,
    visibility: 'extended',
    className: 'response-size-cell'
  },
  {
    key: 'retryCount',
    label: '重试次数',
    width: 80,
    minWidth: 60,
    sortable: true,
    resizable: true,
    visibility: 'full',
    className: 'retry-cell'
  },
  {
    key: 'errorMessage',
    label: '错误信息',
    width: 150,
    minWidth: 100,
    sortable: true,
    resizable: true,
    visibility: 'full',
    className: 'error-cell'
  },
  {
    key: 'actions',
    label: '操作',
    width: 90,
    minWidth: 90,
    sortable: false,
    resizable: false,
    visibility: 'minimal',
    className: 'actions-cell'
  }
]

// 必选字段（不能隐藏的字段）
export const REQUIRED_HISTORY_COLUMNS = ['displayIndex', 'method', 'statusCode', 'duration', 'actions']

// 根据显示模式获取可见列
export const getVisibleHistoryColumns = (mode: HistoryWidthMode, customVisible?: Record<string, boolean>) => {
  if (customVisible) {
    return REPLAY_HISTORY_COLUMNS.filter(col => customVisible[col.key] !== false)
  }
  
  const modeOrder = ['minimal', 'compact', 'standard', 'extended', 'full']
  const currentIndex = modeOrder.indexOf(mode)
  
  return REPLAY_HISTORY_COLUMNS.filter(col => {
    const colIndex = modeOrder.indexOf(col.visibility)
    return colIndex <= currentIndex
  })
}

// 列宽度模式描述
export const HISTORY_WIDTH_MODE_DESCRIPTIONS = {
  minimal: { label: '最小', description: '仅显示核心字段（序号、方法、URL、状态、耗时、操作）' },
  compact: { label: '紧凑', description: '显示常用字段（+重放时间）' },
  standard: { label: '标准', description: '显示标准字段（+成功状态）' },
  extended: { label: '扩展', description: '显示扩展字段（+请求/响应大小）' },
  full: { label: '完整', description: '显示所有字段（+重试次数、错误信息）' }
}