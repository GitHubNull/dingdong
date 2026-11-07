/**
 * DingdongUI 布局组件类型
 */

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
