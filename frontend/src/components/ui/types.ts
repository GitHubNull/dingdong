/**
 * GoditingUI 组件库类型定义
 * 
 * 集中管理所有组件的TypeScript类型定义
 */

// ==================== Basic 组件类型 ====================
export interface ButtonProps {
  type?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'ghost'
  size?: 'small' | 'medium' | 'large'
  disabled?: boolean
  loading?: boolean
  block?: boolean
  round?: boolean
  circle?: boolean
  icon?: string
  htmlType?: 'button' | 'submit' | 'reset'
}

export interface InputProps {
  modelValue?: string | number
  type?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  clearable?: boolean
  size?: 'small' | 'medium' | 'large'
  prefixIcon?: string
  suffixIcon?: string
  maxlength?: number
  showWordLimit?: boolean
}

export interface SelectOption {
  label: string
  value: any
  disabled?: boolean
  children?: SelectOption[]
}

export interface SelectProps {
  modelValue?: any
  options?: SelectOption[]
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  filterable?: boolean
  multiple?: boolean
  size?: 'small' | 'medium' | 'large'
  loading?: boolean
  loadingText?: string
}

// ==================== Form 组件类型 ====================
export interface FormRule {
  required?: boolean
  message?: string
  pattern?: RegExp
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
  validator?: (value: any, rule: FormRule) => boolean | string | Promise<boolean | string>
  trigger?: 'blur' | 'change' | 'input'
}

export type FormRules = Record<string, FormRule | FormRule[]>

export interface FormProps {
  model?: Record<string, any>
  rules?: FormRules
  labelWidth?: string
  labelPosition?: 'left' | 'right' | 'top'
  inline?: boolean
  size?: 'small' | 'medium' | 'large'
  disabled?: boolean
  showMessage?: boolean
  scrollToError?: boolean
}

export interface FieldsetProps {
  legend?: string
  description?: string
  help?: string
  disabled?: boolean
  required?: boolean
  error?: boolean
  errorMessage?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'default' | 'bordered' | 'filled'
  layout?: 'vertical' | 'horizontal' | 'inline'
}

export interface ValidationRule {
  required?: boolean
  message?: string
  pattern?: RegExp
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
  validator?: (value: any) => boolean | string | Promise<boolean | string>
  trigger?: 'blur' | 'change' | 'input'
}

export interface ValidationProps {
  modelValue?: any
  label?: string
  rules?: ValidationRule[]
  required?: boolean
  help?: string
  successMessage?: string
  showSuccess?: boolean
  validateTrigger?: 'blur' | 'change' | 'input' | 'manual'
  size?: 'small' | 'medium' | 'large'
  layout?: 'vertical' | 'horizontal'
  labelWidth?: string
}

export interface UploadFile {
  uid: string
  name: string
  size: number
  type: string
  status: 'ready' | 'uploading' | 'done' | 'error'
  percent?: number
  url?: string
  raw?: File
  response?: any
  error?: any
}

// ==================== Display 组件类型 ====================
export interface TableColumn {
  key: string
  title: string
  dataIndex?: string
  width?: string
  align?: 'left' | 'center' | 'right'
  sortable?: boolean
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
  type?: 'default' | 'search' | 'network' | 'permission' | 'error'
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

// ==================== Navigation 组件类型 ====================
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

// ==================== Feedback 组件类型 ====================
export interface AlertProps {
  type?: 'success' | 'info' | 'warning' | 'error'
  title?: string
  description?: string
  closable?: boolean
  showIcon?: boolean
  center?: boolean
  banner?: boolean
  closeText?: string
  closeIcon?: string
  modelValue?: boolean
}

export interface MessageItem {
  id: string
  type: 'success' | 'info' | 'warning' | 'error'
  content: string
  duration?: number
  closable?: boolean
  showIcon?: boolean
  onClose?: () => void
}

export interface NotificationAction {
  label: string
  type?: 'primary' | 'secondary' | 'link'
  onClick?: () => void
}

export interface NotificationItem {
  id: string
  type: 'success' | 'info' | 'warning' | 'error'
  title?: string
  description: string
  duration?: number
  closable?: boolean
  showIcon?: boolean
  actions?: NotificationAction[]
  onClose?: () => void
}

export interface LoadingProps {
  modelValue?: boolean
  text?: string
  overlay?: boolean
  lock?: boolean
  size?: 'small' | 'medium' | 'large'
  spinnerType?: 'circle' | 'dots' | 'bars' | 'pulse'
  spinnerSize?: string | number
  spinnerColor?: string
  background?: string
  customClass?: string
  zIndex?: number
}

export interface SpinnerProps {
  type?: 'circle' | 'dots' | 'bars' | 'pulse'
  size?: string | number
  color?: string
  bgColor?: string
  speed?: 'slow' | 'normal' | 'fast'
  customClass?: string
}

export interface ConfirmProps {
  modelValue?: boolean
  title?: string
  content?: string
  type?: 'info' | 'success' | 'warning' | 'error'
  showIcon?: boolean
  showCancelButton?: boolean
  confirmText?: string
  cancelText?: string
  confirmButtonType?: 'primary' | 'danger'
  closable?: boolean
  closeOnClickOverlay?: boolean
  beforeConfirm?: () => Promise<boolean> | boolean
  beforeCancel?: () => Promise<boolean> | boolean
}

// ==================== Layout 组件类型 ====================
export interface SplitterProps {
  direction?: 'horizontal' | 'vertical'
  resizerStyle?: Record<string, any>
  split?: boolean
  allowResize?: boolean
  paneCount?: number
  paneStyle?: Record<string, any>
  resizerClass?: string
  paneClass?: string
}

// ==================== 通用事件类型 ====================
export interface ComponentEvents {
  click?: (event: MouseEvent) => void
  change?: (value: any) => void
  input?: (value: any) => void
  focus?: (event: FocusEvent) => void
  blur?: (event: FocusEvent) => void
  keydown?: (event: KeyboardEvent) => void
  keyup?: (event: KeyboardEvent) => void
}

// ==================== 通用尺寸和状态类型 ====================
export type ComponentSize = 'small' | 'medium' | 'large'
export type ComponentType = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info'
export type ComponentStatus = 'normal' | 'success' | 'warning' | 'error' | 'loading'
export type TriggerType = 'hover' | 'click' | 'focus' | 'manual'
export type PlacementType = 
  | 'top' | 'top-start' | 'top-end'
  | 'bottom' | 'bottom-start' | 'bottom-end'
  | 'left' | 'left-start' | 'left-end'
  | 'right' | 'right-start' | 'right-end'