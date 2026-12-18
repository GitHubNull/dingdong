/**
 * DdIcon 模块导航类图标名称（A 类）。
 * 源文件：src/frontend/src/assets/icons/dd-<name>.svg
 * 新增图标需同步：SVG 源文件、本清单、scripts/check-icons.mjs 校验、doc/ai/图标体系.md。
 */
export const DD_ICON_NAMES_NAV = [
  'dd-proxy',
  'dd-traffic',
  'dd-repeater',
  'dd-mock',
  'dd-intruder',
  'dd-session',
  'dd-environment',
  'dd-authz',
  'dd-pipeline',
  'dd-hammer',
  'dd-decoder',
  'dd-target',
  'dd-log',
  'dd-plugins',
  'dd-settings'
] as const

export type DdIconNameNav = (typeof DD_ICON_NAMES_NAV)[number]
