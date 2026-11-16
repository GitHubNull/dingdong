/**
 * 设置模块左栏搜索的纯逻辑：按分组标题 / 条目标题 / 关键词过滤导航。
 */

export interface HighlightSegment {
  text: string
  match: boolean
}

const normalize = (value: string): string => value.trim().toLowerCase()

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
