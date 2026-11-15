import type { Component } from 'vue'
import {
  RiBarChartLine,
  RiBugLine,
  RiCodeLine,
  RiDatabase2Line,
  RiEyeLine,
  RiFileTextLine,
  RiFilter3Line,
  RiFireLine,
  RiFlag2Line,
  RiFlashlightLine,
  RiGlobalLine,
  RiKey2Line,
  RiLinkM,
  RiLock2Line,
  RiMagicLine,
  RiPuzzle2Line,
  RiRobot2Line,
  RiSearchLine,
  RiShieldCheckLine,
  RiToolsLine
} from '@remixicon/vue'

/** 与后端 `plugin/manifest.rs::UI_ICONS` 一一对应，新增/删除需两边同步。 */
const PLUGIN_ICON_COMPONENTS: Record<string, Component> = {
  puzzle: RiPuzzle2Line,
  shield: RiShieldCheckLine,
  bug: RiBugLine,
  search: RiSearchLine,
  eye: RiEyeLine,
  lock: RiLock2Line,
  key: RiKey2Line,
  code: RiCodeLine,
  database: RiDatabase2Line,
  globe: RiGlobalLine,
  robot: RiRobot2Line,
  wand: RiMagicLine,
  filter: RiFilter3Line,
  flag: RiFlag2Line,
  tools: RiToolsLine,
  chart: RiBarChartLine,
  file: RiFileTextLine,
  link: RiLinkM,
  flash: RiFlashlightLine,
  fire: RiFireLine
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

export function pluginIconComponent(icon: string | null | undefined): Component | null {
  if (!icon) return null
  return PLUGIN_ICON_COMPONENTS[icon] ?? null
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
