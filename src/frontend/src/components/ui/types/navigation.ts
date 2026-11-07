/**
 * DingdongUI 导航组件类型
 */

export interface BreadcrumbItem {
  title: string
  path?: string
  icon?: string
  disabled?: boolean
}

export interface StepItem {
  title: string
  description?: string
  subTitle?: string
  icon?: string
  status?: 'wait' | 'process' | 'finish' | 'error'
  disabled?: boolean
  [key: string]: any
}

export interface MenuItem {
  key: string | number
  title: string
  icon?: string
  disabled?: boolean
  badge?: number | string
  type?: 'item' | 'group' | 'divider' | 'submenu'
  children?: MenuItem[]
  path?: string
  target?: '_blank' | '_self'
  danger?: boolean
  [key: string]: any
}
