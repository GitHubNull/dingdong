/** 右键菜单颜色子菜单选项（批量/单条色板集合由工厂函数产出，便于 i18n）。 */

export interface ColorOption {
  value: string
  color: string
  label: string
}

export function batchColorOptions(t: (key: string) => string): ColorOption[] {
  return [
    { value: '#ff4444', color: '#ef4444', label: t('ui.colorPicker.red') },
    { value: '#44ff44', color: '#22c55e', label: t('ui.colorPicker.green') },
    { value: '#4444ff', color: '#3b82f6', label: t('ui.colorPicker.blue') },
    { value: '#ffff44', color: '#eab308', label: t('ui.colorPicker.yellow') }
  ]
}

export function singleColorOptions(t: (key: string) => string): ColorOption[] {
  return [
    { value: '#ff4444', color: '#ef4444', label: t('request.contextMenu.colors.red') },
    { value: '#ff8844', color: '#f97316', label: t('request.contextMenu.colors.orange') },
    { value: '#ffff44', color: '#eab308', label: t('request.contextMenu.colors.yellow') },
    { value: '#44ff44', color: '#22c55e', label: t('request.contextMenu.colors.green') },
    { value: '#4444ff', color: '#3b82f6', label: t('request.contextMenu.colors.blue') },
    { value: '#8844ff', color: '#a855f7', label: t('request.contextMenu.colors.purple') },
    { value: '#44ffff', color: '#06b6d4', label: t('request.contextMenu.colors.cyan') },
    { value: '#ff44ff', color: '#ec4899', label: t('request.contextMenu.colors.pink') }
  ]
}
