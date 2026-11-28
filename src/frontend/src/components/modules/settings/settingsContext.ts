/**
 * 设置模块与双作用域页面的上下文：设置模块按当前目录标签提供默认编辑层级，
 * 页面首次挂载时读取（标签【项目】→ 项目作用域，否则用户作用域）。
 */

import type { ComputedRef, InjectionKey } from 'vue'
import type { SettingsScope } from '@/services/api'

export const SETTINGS_DEFAULT_SCOPE: InjectionKey<ComputedRef<SettingsScope>> = Symbol(
  'dingdong-settings-default-scope'
)