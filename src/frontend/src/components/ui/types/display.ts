/**
 * DingdongUI 数据展示组件类型
 */

export interface TableColumn {
  key: string
  title: string
  dataIndex?: string
  width?: string
  align?: 'left' | 'center' | 'right'
  sortable?: boolean
  /** 排序取值器（仅排序用，不影响单元格渲染） */
  sortValue?: (record: any) => unknown
  fixed?: 'left' | 'right'
  formatter?: (value: any, record: any) => string
}

export interface TableProps {
  columns: TableColumn[]
  dataSource: any[]
  title?: string
  size?: 'small' | 'medium' | 'large'
  bordered?: boolean
  striped?: boolean
  hoverable?: boolean
  loading?: boolean
  rowKey?: string | ((record: any) => string)
  rowSelection?: boolean
  pagination?: boolean
  showHeader?: boolean
  sticky?: boolean
}

export interface TreeNode {
  [key: string]: any
  children?: TreeNode[]
}

export interface TreeProps {
  data?: TreeNode[]
  checkable?: boolean
  selectable?: boolean
  draggable?: boolean
  searchable?: boolean
  showIcon?: boolean
  showLine?: boolean
  defaultExpandAll?: boolean
  expandedKeys?: (string | number)[]
  selectedKeys?: (string | number)[]
  checkedKeys?: (string | number)[]
  keyField?: string
  titleField?: string
  childrenField?: string
  iconField?: string
  disabledField?: string
  indent?: number
  size?: 'small' | 'medium' | 'large'
}

export interface AccordionItem {
  key: string | number
  title: string
  content?: string
  disabled?: boolean
  extra?: string
}

export interface DescriptionItem {
  label: string
  value: any
  span?: number
  labelStyle?: string
  valueStyle?: string
  [key: string]: any
}

export interface EmptyProps {
  description?: string
  image?: string
  icon?: string
  size?: 'small' | 'medium' | 'large'
}

export interface SkeletonProps {
  loading?: boolean
  avatar?: boolean | { size?: 'small' | 'medium' | 'large'; shape?: 'circle' | 'square' }
  title?: boolean | { width?: string }
  paragraph?: boolean | { rows?: number; widths?: string[] }
  animated?: boolean
  size?: 'small' | 'medium' | 'large'
  direction?: 'horizontal' | 'vertical'
}
