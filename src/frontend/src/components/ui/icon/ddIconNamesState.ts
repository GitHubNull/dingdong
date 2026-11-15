/**
 * DdIcon 状态指示与空态图标名称（D 类）。
 * 用于状态栏运行态指示与 GEmpty 空态插画位。
 */
export const DD_ICON_NAMES_STATE = [
  'dd-proxy-on',
  'dd-proxy-off',
  'dd-intercept-armed',
  'dd-record',
  'dd-empty-box',
  'dd-empty-search',
  'dd-empty-filter',
  'dd-empty-log',
  'dd-empty-error'
] as const

export type DdIconNameState = (typeof DD_ICON_NAMES_STATE)[number]
