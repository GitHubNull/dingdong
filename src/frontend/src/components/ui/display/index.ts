/**
 * 数据展示UI组件包
 * 
 * 包含用于展示和呈现数据的组件，这些组件通常：
 * - 专注于信息的可视化展示
 * - 提供清晰的数据结构化呈现
 * - 支持多种展示模式和样式
 * - 适用于数据密集型界面
 */

// 容器展示组件
export { default as GCard } from './GCard.vue'
export { default as GPanel } from './GPanel.vue'
export { default as GAccordion } from './GAccordion.vue'
export { default as GToolbar } from './GToolbar.vue'
export { default as GStatusBar } from './GStatusBar.vue'

// 数据表格
export { default as GTable } from './GTable.vue'

// 状态展示组件
export { default as GBadge } from './GBadge.vue'
export { default as GProgress } from './GProgress.vue'
export { default as GAvatar } from './GAvatar.vue'

// 占位和空状态组件
export { default as GEmpty } from './GEmpty.vue'
export { default as GEmptyAction } from './GEmptyAction.vue'
export { default as GSkeleton } from './GSkeleton.vue'

// 工作台面板组件
export { default as GPanelHeader } from './GPanelHeader.vue'
export { default as GVirtualList } from './GVirtualList.vue'

// 导出相关类型
export type { 
  TableColumn, 
  TableProps,
  AccordionItem, 
  TreeNode, 
  TreeProps,
  DescriptionItem, 
  EmptyProps, 
  SkeletonProps 
} from '../types'

// 这个包专注于：
// ✅ 数据可视化展示
// ✅ 信息结构化呈现
// ✅ 状态和进度显示
// ✅ 内容组织和分组
// ✅ 列表和树形展示
// ✅ 空状态和占位符
// ✅ 描述性信息展示