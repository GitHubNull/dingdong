/**
 * 重放器原始请求列表的列定义配置
 * 基于主请求列表的列配置系统，适配重放器的需求
 */

export interface OriginalRequestColumn {
  key: string
  label: string
  width: number
  minWidth: number
  sortable: boolean
  resizable: boolean
  visibility: 'minimal' | 'compact' | 'standard' | 'extended' | 'full'
  className: string
}

export type OriginalWidthMode = 'minimal' | 'compact' | 'standard' | 'extended' | 'full'

// 原始请求列表的列定义
export const ORIGINAL_REQUEST_COLUMNS: OriginalRequestColumn[] = [
  {
    key: 'displayIndex',
    label: '显示序号',
    width: 80,
    minWidth: 60,
    sortable: false,
    resizable: true,
    visibility: 'minimal',
    className: 'index-cell'
  },
  {
    key: 'dataSequence',
    label: '数据序号',
    width: 100,
    minWidth: 80,
    sortable: true,
    resizable: true,
    visibility: 'compact',
    className: 'data-seq-cell'
  },
  {
    key: 'method',
    label: '方法',
    width: 80,
    minWidth: 60,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'method-cell'
  },
  {
    key: 'host',
    label: '主机',
    width: 150,
    minWidth: 100,
    sortable: true,
    resizable: true,
    visibility: 'compact',
    className: 'host-cell'
  },
  {
    key: 'path',
    label: '路径',
    width: 200,
    minWidth: 150,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'path-cell'
  },
  {
    key: 'url',
    label: 'URL',
    width: 300,
    minWidth: 200,
    sortable: true,
    resizable: true,
    visibility: 'standard',
    className: 'url-cell'
  },
  {
    key: 'statusCode',
    label: '状态',
    width: 80,
    minWidth: 60,
    sortable: true,
    resizable: true,
    visibility: 'minimal',
    className: 'status-cell'
  },
  {
    key: 'timestamp',
    label: '时间',
    width: 100,
    minWidth: 80,
    sortable: true,
    resizable: true,
    visibility: 'compact',
    className: 'time-cell'
  },
  {
    key: 'responseTime',
    label: '耗时',
    width: 80,
    minWidth: 60,
    sortable: true,
    resizable: true,
    visibility: 'standard',
    className: 'duration-cell'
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
    key: 'contentType',
    label: '内容类型',
    width: 120,
    minWidth: 100,
    sortable: true,
    resizable: true,
    visibility: 'full',
    className: 'content-type-cell'
  }
]

// 必选字段（不能隐藏的字段）
export const REQUIRED_ORIGINAL_COLUMNS = ['displayIndex', 'method', 'statusCode']

// 根据显示模式获取可见列
export const getVisibleOriginalColumns = (mode: OriginalWidthMode, customVisible?: Record<string, boolean>) => {
  if (customVisible) {
    return ORIGINAL_REQUEST_COLUMNS.filter(col => customVisible[col.key] !== false)
  }
  
  const modeOrder = ['minimal', 'compact', 'standard', 'extended', 'full']
  const currentIndex = modeOrder.indexOf(mode)
  
  return ORIGINAL_REQUEST_COLUMNS.filter(col => {
    const colIndex = modeOrder.indexOf(col.visibility)
    return colIndex <= currentIndex
  })
}

// 列宽度模式描述
export const ORIGINAL_WIDTH_MODE_DESCRIPTIONS = {
  minimal: { label: '最小', description: '仅显示最核心字段（序号、方法、路径、状态）' },
  compact: { label: '紧凑', description: '显示常用字段（+主机、数据序号、时间）' },
  standard: { label: '标准', description: '显示标准字段（+URL、耗时）' },
  extended: { label: '扩展', description: '显示扩展字段（+请求/响应大小）' },
  full: { label: '完整', description: '显示所有字段（+内容类型等）' }
}