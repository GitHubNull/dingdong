/**
 * UI相关类型定义
 */

// 面板状态类型
export interface PanelState {
  id: string
  visible: boolean
  position: 'top' | 'bottom' | 'left' | 'right' | 'center'
  width?: number
  height?: number
  order: number
  pinned: boolean
  collapsed: boolean
}

// 过滤器配置类型
export interface FilterConfig {
  search: string
  method: string
  host: string
  statusCode: string
  contentType: string
  timeRange?: {
    start?: Date
    end?: Date
  }
  sizeRange?: {
    min?: number
    max?: number
  }
}

// 排序配置类型
export interface SortConfig {
  column: string
  direction: 'asc' | 'desc'
}

// 列配置类型
export interface ColumnConfig {
  key: string
  label: string
  width: number
  visible: boolean
  sortable: boolean
  resizable: boolean
  className?: string
  align?: 'left' | 'center' | 'right'
  formatter?: (value: any) => string
}

// 视图模式类型
export type ViewMode = 'raw' | 'pretty' | 'hex' | 'render' | 'json' | 'xml' | 'html'

// 主题类型
export interface Theme {
  name: string
  primary: string
  secondary: string
  background: string
  surface: string
  text: string
  border: string
  success: string
  warning: string
  error: string
  info: string
}

// 布局配置类型
export interface LayoutConfig {
  regions: {
    top: PanelState[]
    bottom: PanelState[]
    left: PanelState[]
    right: PanelState[]
    center: PanelState[]
  }
  dragLocked: boolean
  defaultSizes: {
    topHeight: number
    bottomHeight: number
    leftWidth: number
    rightWidth: number
  }
}

// 快捷键配置类型
export interface KeyBinding {
  key: string
  modifiers: ('ctrl' | 'alt' | 'shift' | 'meta')[]
  action: string
  description: string
  enabled: boolean
}

// 设置配置类型
export interface Settings {
  theme: string
  fontSize: number
  fontFamily: string
  layout: LayoutConfig
  keyBindings: KeyBinding[]
  proxy: {
    port: number
    enableHTTPS: boolean
    enableIntercept: boolean
    autoScroll: boolean
  }
  ui: {
    showLineNumbers: boolean
    wordWrap: boolean
    autoFormat: boolean
    highlightSyntax: boolean
  }
  filters: {
    defaultFilters: FilterConfig
    saveFilters: boolean
  }
}

// 上下文菜单项类型
export interface ContextMenuItem {
  id: string
  label: string
  icon?: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separator?: boolean
  submenu?: ContextMenuItem[]
}

// 通知类型
export interface Notification {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title: string
  message: string
  duration?: number
  actions?: {
    label: string
    action: () => void
  }[]
  timestamp: Date
}

// 工具栏按钮类型
export interface ToolbarButton {
  id: string
  label: string
  icon: string
  tooltip?: string
  disabled?: boolean
  active?: boolean
  badge?: string | number
  onClick: () => void
}

// 标签页类型
export interface TabItem {
  id: string
  title: string
  icon?: string
  closable: boolean
  dirty?: boolean
  component: string
  props?: Record<string, any>
}

// 分割器配置类型
export interface SplitterConfig {
  direction: 'horizontal' | 'vertical'
  initialSize: number
  minSize: number
  maxSize: number
  resizable: boolean
  collapsible: boolean
}