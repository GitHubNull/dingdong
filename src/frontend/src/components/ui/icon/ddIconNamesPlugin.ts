/**
 * DdIcon 插件图标名称（B 类）。
 * 键名（去 dd- 前缀）与后端 plugin/manifest.rs::UI_ICONS 一一对应，不得随意增删改名。
 */
export const DD_ICON_NAMES_PLUGIN = [
  'dd-puzzle',
  'dd-shield',
  'dd-bug',
  'dd-search',
  'dd-eye',
  'dd-lock',
  'dd-key',
  'dd-code',
  'dd-database',
  'dd-globe',
  'dd-robot',
  'dd-wand',
  'dd-filter',
  'dd-flag',
  'dd-tools',
  'dd-chart',
  'dd-file',
  'dd-link',
  'dd-flash',
  'dd-fire'
] as const

export type DdIconNamePlugin = (typeof DD_ICON_NAMES_PLUGIN)[number]
