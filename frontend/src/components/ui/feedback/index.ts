/**
 * 反馈UI组件包
 * 
 * 包含用于用户反馈和交互的组件，这些组件通常：
 * - 提供即时的用户反馈和提示
 * - 支持模态和非模态的交互模式
 * - 增强用户操作的确认和指引
 * - 适用于丰富的交互体验需求
 */

// 弹出层组件
export { default as GModal } from './GModal.vue'
export { default as GTooltip } from './GTooltip.vue'

// 下拉菜单组件
export { default as GDropdown } from './GDropdown.vue'
export { default as GDropdownItem } from './GDropdownItem.vue'

// 反馈提示组件
export { default as GAlert } from './GAlert.vue'
export { default as GMessage } from './GMessage.vue'
export { default as GNotification } from './GNotification.vue'

// 加载和确认组件
export { default as GLoading } from './GLoading.vue'
export { default as GSpinner } from './GSpinner.vue'
export { default as GConfirm } from './GConfirm.vue'

// 导出相关类型
export type { 
  AlertProps,
  MessageItem, 
  NotificationItem, 
  NotificationAction,
  LoadingProps, 
  SpinnerProps,
  ConfirmProps 
} from '../types'

// 这个包专注于：
// ✅ 用户交互反馈
// ✅ 模态和弹出交互
// ✅ 操作确认和提示
// ✅ 加载状态展示
// ✅ 消息通知系统
// ✅ 丰富的交互体验