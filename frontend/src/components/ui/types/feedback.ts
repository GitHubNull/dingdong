/**
 * DingdongUI 用户反馈组件类型
 */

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
