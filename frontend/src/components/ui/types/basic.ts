/**
 * DingdongUI 基础组件类型
 */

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
