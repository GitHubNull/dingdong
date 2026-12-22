import type { TableColumn } from '../types'

export interface GTableProps {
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
  selectedRowKeys?: string[]
  pagination?: boolean
  showHeader?: boolean
  sticky?: boolean
  showRowNumber?: boolean
  rowNumberStart?: number
  columnDraggable?: boolean
  columnWidths?: Record<string, number>
  showResizeHandle?: boolean
  resizeHandleIcon?: string
  showBorder?: boolean
  maxHeight?: string
  fillHeight?: boolean
  tableLayout?: 'auto' | 'fixed'
  emptyText?: string
  emptyHint?: string
  /** 当前选中行（持久高亮，匹配 rowKey） */
  activeRowKey?: string | number | null
  /** 受控排序字段（undefined=非受控；''=受控无排序） */
  sortKey?: string
  /** 受控排序方向 */
  sortOrder?: 'asc' | 'desc' | null
}
