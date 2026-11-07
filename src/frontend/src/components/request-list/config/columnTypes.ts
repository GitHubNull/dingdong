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

// 必选字段定义 - 仅序列与 URL 不可隐藏，其余字段均可自由配置
export const REQUIRED_COLUMNS = ['dataSequence', 'url']

// 调试函数：获取列定义的统计信息
