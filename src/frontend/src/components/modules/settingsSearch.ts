/**
 * 设置模块左栏导航的纯逻辑：作用域标签过滤、按分组标题 / 条目标题 / 关键词过滤与高亮。
 */

import type { ScopeFilter } from './settingsConfig'

export interface HighlightSegment {
  text: string
  match: boolean
}

const normalize = (value: string): string => value.trim().toLowerCase()

/** 按作用域标签过滤目录：'all' 原样返回，否则只保留声明了该作用域的条目。 */
export function filterGroupsByScope<
  T extends { scopes: readonly string[] },
  G extends { items: T[] }
>(groups: G[], scope: ScopeFilter): G[] {
  if (scope === 'all') return groups
  const result: G[] = []
  for (const group of groups) {
    const items = group.items.filter((item) => item.scopes.includes(scope))
    if (items.length) result.push({ ...group, items })
  }
  return result
}

const itemMatches = (
  item: { title: string; keywords?: string[] },
  query: string
): boolean => {
  if (normalize(item.title).includes(query)) return true
  return (item.keywords ?? []).some((keyword) => normalize(keyword).includes(query))
}

export function filterSettingGroups<
  T extends { title: string; keywords?: string[] },
  G extends { title: string; items: T[] }
>(groups: G[], query: string): G[] {
  const needle = normalize(query)
  if (!needle) return groups
  const result: G[] = []
  for (const group of groups) {
    if (normalize(group.title).includes(needle)) {
      result.push(group)
      continue
    }
    const items = group.items.filter((item) => itemMatches(item, needle))
    if (items.length) result.push({ ...group, items })
  }
  return result
}

export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const needle = normalize(query)
  if (!needle) return [{ text, match: false }]
  const lowerText = text.toLowerCase()
  const segments: HighlightSegment[] = []
  let start = 0
  let index = lowerText.indexOf(needle)
  while (index !== -1) {
    if (index > start) segments.push({ text: text.slice(start, index), match: false })
    segments.push({ text: text.slice(index, index + needle.length), match: true })
    start = index + needle.length
    index = lowerText.indexOf(needle, start)
  }
  if (start < text.length) segments.push({ text: text.slice(start), match: false })
  return segments
}
