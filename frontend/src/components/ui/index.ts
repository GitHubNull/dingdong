/**
 * DingdongUI 组件库主导出文件
 * 
 * 采用分包架构，按功能和用途对组件进行分类：
 * - basic/: 基础表单控件和交互元素
 * - form/: 复杂表单组件和表单容器
 * - display/: 数据展示和可视化组件
 * - navigation/: 导航和页面定位组件
 * - layout/: 布局和空间分割组件
 * - feedback/: 用户反馈和交互组件
 */

// 基础UI组件包 - 基础表单控件和交互元素
export * from './basic'

// 表单组件包 - 复杂表单组件和表单容器
export * from './form'

// 数据展示组件包 - 数据展示和可视化组件
export * from './display'

// 导航组件包 - 导航和页面定位组件
export * from './navigation'

// 布局组件包 - 布局和空间分割组件
export * from './layout'

// 反馈组件包 - 用户反馈和交互组件
export * from './feedback'

// 导出所有类型
export * from './types'

// 组件库信息
export const VERSION = '1.9.0'
export const PACKAGE_NAME = 'DingdongUI'