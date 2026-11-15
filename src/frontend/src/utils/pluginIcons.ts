import type { Component } from 'vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import type { DdIconName } from '@/components/ui/icon'

/**
 * 插件 manifest icon 键 → DdIcon 名称映射。
 * 键与后端 plugin/manifest.rs::UI_ICONS 一一对应，不得随意增删改名。
 */
const PLUGIN_ICON_NAMES: Record<string, DdIconName> = {
  puzzle: 'dd-puzzle',
  shield: 'dd-shield',
  bug: 'dd-bug',
  search: 'dd-search',
  eye: 'dd-eye',
  lock: 'dd-lock',
  key: 'dd-key',
  code: 'dd-code',
  database: 'dd-database',
  globe: 'dd-globe',
  robot: 'dd-robot',
  wand: 'dd-wand',
  filter: 'dd-filter',
  flag: 'dd-flag',
  tools: 'dd-tools',
  chart: 'dd-chart',
  file: 'dd-file',
  link: 'dd-link',
  flash: 'dd-flash',
  fire: 'dd-fire'
}

const BADGE_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#14b8a6',
  '#ef4444',
  '#6366f1'
]

/** 插件 icon 键 → DdIcon 名称；未识别返回 null。 */
export function pluginIconName(icon: string | null | undefined): DdIconName | null {
  if (!icon) return null
  return PLUGIN_ICON_NAMES[icon] ?? null
}

/** 插件 icon 键 → 可渲染组件（透传 size/class 等 attrs）。 */
export function pluginIconComponent(icon: string | null | undefined): Component | null {
  const name = pluginIconName(icon)
  return name ? ddIconComponent(name) : null
}

/** 缺省图标兜底：插件名称首字符（按字符而非字节，兼容中文）。 */
export function pluginInitial(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return Array.from(trimmed)[0]!.toUpperCase()
}

export function pluginBadgeColor(name: string): string {
  let hash = 0
  for (const char of name) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  }
  return BADGE_COLORS[hash % BADGE_COLORS.length]!
}
