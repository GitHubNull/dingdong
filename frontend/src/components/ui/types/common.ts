/**
 * DingdongUI 通用事件、尺寸与状态类型
 */

export interface ComponentEvents {
  click?: (event: MouseEvent) => void
  change?: (value: any) => void
  input?: (value: any) => void
  focus?: (event: FocusEvent) => void
  blur?: (event: FocusEvent) => void
  keydown?: (event: KeyboardEvent) => void
  keyup?: (event: KeyboardEvent) => void
}

export type ComponentSize = 'small' | 'medium' | 'large'
export type ComponentType = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info'
export type ComponentStatus = 'normal' | 'success' | 'warning' | 'error' | 'loading'
export type TriggerType = 'hover' | 'click' | 'focus' | 'manual'
export type PlacementType = 
  | 'top' | 'top-start' | 'top-end'
  | 'bottom' | 'bottom-start' | 'bottom-end'
  | 'left' | 'left-start' | 'left-end'
  | 'right' | 'right-start' | 'right-end'
