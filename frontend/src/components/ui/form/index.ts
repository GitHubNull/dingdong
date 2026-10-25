/**
 * 表单UI组件包
 * 
 * 包含复杂的表单控件和表单容器组件，这些组件通常：
 * - 提供高级的表单功能和交互体验
 * - 支持复杂的数据绑定和验证
 * - 提供丰富的配置选项和自定义能力
 * - 适用于构建完整的表单系统
 */

// 表单容器和验证
export { default as GForm } from './GForm.vue'
export { default as GFormItem } from './GFormItem.vue'
export { default as GFieldset } from './GFieldset.vue'
export { default as GValidation } from './GValidation.vue'

// 高级输入控件
export { default as GNumberInput } from '../basic/GNumberInput.vue'
export { default as GSearchInput } from './GSearchInput.vue'
export { default as GCodeEditor } from './GCodeEditor.vue'

// 选择器控件
export { default as GSlider } from './GSlider.vue'
export { default as GColorPicker } from './GColorPicker.vue'
export { default as GDatePicker } from './GDatePicker.vue'
export { default as GTimePicker } from './GTimePicker.vue'

// 文件上传控件
export { default as GFileUpload } from './GFileUpload.vue'

// 导出相关类型
export type { 
  FormRule, 
  FormRules, 
  FormProps,
  FieldsetProps,
  ValidationRule, 
  ValidationProps,
  UploadFile 
} from '../types'

// 这个包专注于：
// ✅ 复杂表单控件
// ✅ 表单容器和验证
// ✅ 高级用户交互
// ✅ 丰富的配置选项
// ✅ 文件上传和处理
// ✅ 时间日期选择
// ✅ 表单验证系统