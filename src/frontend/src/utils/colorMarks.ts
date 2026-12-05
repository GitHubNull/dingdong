import { i18n } from '@/i18n'

export interface ColorMarkOption {
  value: string
  /** 中文兜底文案，展示一律走 colorMarkLabel() */
  label: string
  color: string
  labelKey: string
}

export const COLOR_MARK_OPTIONS: readonly ColorMarkOption[] = [
  { value: 'none', label: '无颜色', color: '#f3f4f6', labelKey: 'ui.colorPicker.noColor' },
  { value: 'red', label: '红色', color: '#ef4444', labelKey: 'ui.colorPicker.red' },
  { value: 'orange', label: '橙色', color: '#f97316', labelKey: 'ui.colorPicker.orange' },
  { value: 'yellow', label: '黄色', color: '#eab308', labelKey: 'ui.colorPicker.yellow' },
  { value: 'green', label: '绿色', color: '#22c55e', labelKey: 'ui.colorPicker.green' },
  { value: 'blue', label: '蓝色', color: '#3b82f6', labelKey: 'ui.colorPicker.blue' },
  { value: 'purple', label: '紫色', color: '#a855f7', labelKey: 'ui.colorPicker.purple' },
  { value: 'pink', label: '粉色', color: '#ec4899', labelKey: 'ui.colorPicker.pink' },
  { value: 'gray', label: '灰色', color: '#6b7280', labelKey: 'ui.colorPicker.gray' }
]

/** 颜色标记显示名（跟随当前语言） */
export function colorMarkLabel(value: string): string {
  const option = COLOR_MARK_OPTIONS.find(entry => entry.value === value)
  return option ? i18n.global.t(option.labelKey) : value
}
