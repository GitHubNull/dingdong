/**
 * 导航UI组件包
 * 
 * 包含用于页面和内容导航的组件，这些组件通常：
 * - 提供页面间和内容间的导航功能
 * - 支持多层级的信息架构
 * - 增强用户的定位和导航体验
 * - 适用于复杂的应用程序结构
 */

// 选项卡导航
export { default as GTabs } from './GTabs.vue'
export { default as GTabPanel } from './GTabPanel.vue'

// 路径导航
export { default as GBreadcrumb } from './GBreadcrumb.vue'

// 分页导航
export { default as GPagination } from './GPagination.vue'

// 步骤导航
export { default as GSteps } from './GSteps.vue'

// 菜单导航
export { default as GMenu } from './GMenu.vue'

// 抽屉导航
export { default as GDrawer } from './GDrawer.vue'

// 导出相关类型
export type { 
  BreadcrumbItem, 
  StepItem, 
  MenuItem 
} from '../types'

// 这个包专注于：
// ✅ 页面导航和定位
// ✅ 内容分组和切换
// ✅ 层级结构展示
// ✅ 用户路径指引
// ✅ 分页和步骤导航
// ✅ 菜单和侧边栏导航
// ✅ 模态导航和抽屉