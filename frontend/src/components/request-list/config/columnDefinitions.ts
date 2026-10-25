/**
 * 请求列表列定义配置
 * 完整的20个字段配置 - 支持增强请求列表的所有功能
 */

export interface ColumnDefinition {
  key: string
  label: string
  width: number
  minWidth: number
  className: string
  sortable: boolean
  resizable: boolean
  visibility: 'minimal' | 'compact' | 'standard' | 'extended' | 'full'
  description?: string // 字段描述，便于用户理解
  defaultVisible?: boolean // 默认是否可见，用于初始配置
  priority: 'core' | 'important' | 'secondary' | 'auxiliary' // 重要性级别
  frozen?: boolean // 是否冻结列
  compactWidth?: number // 紧凑模式下的宽度
}

// 必选字段定义 - 按照用户要求的完整20个字段顺序
export const REQUIRED_COLUMNS = [
  'dataSequence', 'host', 'method', 'targetPort', 'url', 'hasParams', 
  'isModified', 'statusCode', 'responseLength', 'contentType', 'fileExtension', 
  'pageTitle', 'note', 'isTLS', 'ipAddress', 'cookies', 'dateTime', 
  'listenPort', 'startTime', 'endTime'
]

// 调试函数：获取列定义的统计信息
export function getColumnStats() {
  return {
    totalColumns: REQUEST_COLUMNS.length,
    requiredColumns: REQUIRED_COLUMNS.length,
    allColumnKeys: REQUEST_COLUMNS.map(col => col.key),
    requiredColumnKeys: REQUIRED_COLUMNS,
    missingRequired: REQUIRED_COLUMNS.filter(key => !REQUEST_COLUMNS.find(col => col.key === key))
  }
}

export const REQUEST_COLUMNS: ColumnDefinition[] = [
  // 按重要性级别重新组织的20个字段 - 实现智能宽度管理
  
  // === 核心字段 (冻结 + 必显) ===
  { 
    key: 'dataSequence', 
    label: '序号', 
    width: 80, 
    minWidth: 60, 
    compactWidth: 60,
    className: 'data-seq-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求在列表中的顺序编号',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'method', 
    label: '方法', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 50,
    className: 'method-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: 'HTTP请求方法 (GET, POST, PUT, DELETE等)',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'host', 
    label: '主机', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'host-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '目标服务器的主机名或域名',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'url', 
    label: 'URL', 
    width: 250, 
    minWidth: 120, 
    compactWidth: 180,
    className: 'url-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求的URL路径和查询参数',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'statusCode', 
    label: '状态码', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 60,
    className: 'status-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: 'HTTP响应状态码',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'responseLength', 
    label: '长度', 
    width: 80, 
    minWidth: 60, 
    compactWidth: 70,
    className: 'length-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '响应内容的字节大小',
    defaultVisible: true,
    priority: 'core'
  },
  { 
    key: 'dateTime', 
    label: '时间', 
    width: 140, 
    minWidth: 100, 
    compactWidth: 120,
    className: 'datetime-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求发生的日期和时间',
    defaultVisible: true,
    priority: 'core'
  },

  // === 重要字段 ===
  { 
    key: 'targetPort', 
    label: '端口', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 60,
    className: 'port-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '目标服务器的端口号',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'contentType', 
    label: '媒体', 
    width: 100, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'type-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '响应的MIME类型',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'isTLS', 
    label: 'TLS', 
    width: 60, 
    minWidth: 40, 
    compactWidth: 50,
    className: 'tls-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '是否使用HTTPS/TLS加密连接',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'ipAddress', 
    label: 'IP', 
    width: 100, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'ip-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '目标服务器的IP地址',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'fileExtension', 
    label: '扩展名', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 60,
    className: 'ext-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '请求URL中的文件扩展名',
    defaultVisible: true,
    priority: 'important'
  },

  // === 次要字段 ===
  { 
    key: 'hasParams', 
    label: '参数', 
    width: 50, 
    minWidth: 40, 
    compactWidth: 45,
    className: 'params-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'standard',
    description: '请求是否包含查询参数或POST数据',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'isModified', 
    label: '已编辑', 
    width: 50, 
    minWidth: 40, 
    compactWidth: 45,
    className: 'modified-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'standard',
    description: '请求是否在代理过程中被修改',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'note', 
    label: '备注', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'notes-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '用户添加的自定义备注信息',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'cookies', 
    label: 'Cookie', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'cookie-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: 'Cookie信息',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'listenPort', 
    label: '监听端口', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 60,
    className: 'listen-port-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '代理服务器监听端口',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'pageTitle', 
    label: '标题', 
    width: 90, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'title-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '响应页面的HTML标题',
    defaultVisible: true,
    priority: 'secondary'
  },

  // === 辅助字段 ===
  { 
    key: 'startTime', 
    label: '计时器开始', 
    width: 115, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'start-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'extended',
    description: '请求开始处理的时间戳',
    defaultVisible: true,
    priority: 'auxiliary'
  },
  { 
    key: 'endTime', 
    label: '计时器结束', 
    width: 115, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'end-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'extended',
    description: '请求处理完成的时间戳',
    defaultVisible: true,
    priority: 'auxiliary'
  }
]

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