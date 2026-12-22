/**
 * 基础UI组件包
 * 
 * 包含最基础的表单输入控件和交互元素，这些组件通常：
 * - 提供基础的用户输入功能
 * - 遵循统一的设计规范
 * - 支持表单验证和双向绑定
 * - 可以独立使用，也可以组合使用
 */

// 按钮相关
export { default as GButton } from './GButton.vue'

// 输入控件
export { default as GInput } from './GInput.vue'
export { default as GNumberInput } from './GNumberInput.vue'
export { default as GTextarea } from './GTextarea.vue'
export { default as GSelect } from './GSelect.vue'
export { default as GMultiSelect } from './GMultiSelect.vue'

// 选择控件
export { default as GCheckbox } from './GCheckbox.vue'
export { default as GRadio } from './GRadio.vue'
export { default as GSwitch } from './GSwitch.vue'

// 导出相关类型
export type { 
  ButtonProps, 
  InputProps, 
  SelectOption, 
  SelectProps 
} from '../types'

// 这个包专注于：
// ✅ 基础表单控件
// ✅ 用户输入交互
// ✅ 标准化的尺寸和状态
// ✅ 无依赖的独立组件