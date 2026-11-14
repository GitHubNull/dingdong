import type { RecentProject } from '@/services/api/projectTypes'

export type RecentProjectSort = 'recent' | 'oldest' | 'nameAsc' | 'nameDesc'

export interface HighlightSegment {
  text: string
  match: boolean
}

export const DEFAULT_RECENT_DISPLAY_LIMIT = 9

function timeValue(value: string): number {
  const time = Date.parse(value)
  return Number.isNaN(time) ? 0 : time
}

function compareName(a: RecentProject, b: RecentProject): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

function comparator(sort: RecentProjectSort): (a: RecentProject, b: RecentProject) => number {
  switch (sort) {
    case 'oldest':
      return (a, b) => timeValue(a.lastOpenedAt) - timeValue(b.lastOpenedAt)
    case 'nameAsc':
      return compareName
    case 'nameDesc':
      return (a, b) => compareName(b, a)
    case 'recent':
    default:
      return (a, b) => timeValue(b.lastOpenedAt) - timeValue(a.lastOpenedAt)
  }
}

export function normalizeRecentQuery(query: string): string {
  return query.trim().toLowerCase()
}

export function filterAndSortRecentProjects(
  items: RecentProject[],
  query: string,
  sort: RecentProjectSort,
  limit: number
): RecentProject[] {
  const needle = normalizeRecentQuery(query)
  const filtered = needle
    ? items.filter(
        (item) =>
          item.name.toLowerCase().includes(needle) ||
          item.path.toLowerCase().includes(needle)
      )
    : [...items]
  filtered.sort(comparator(sort))
  if (needle) return filtered
  const size = Number.isFinite(limit)
    ? Math.max(1, Math.trunc(limit))
    : DEFAULT_RECENT_DISPLAY_LIMIT
  return filtered.slice(0, size)
}

export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const needle = query.trim()
  if (!needle) return [{ text, match: false }]
  const lowerText = text.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  const segments: HighlightSegment[] = []
  let start = 0
  let index = lowerText.indexOf(lowerNeedle)
  while (index !== -1) {
    if (index > start) segments.push({ text: text.slice(start, index), match: false })
    segments.push({ text: text.slice(index, index + needle.length), match: true })
    start = index + needle.length
    index = lowerText.indexOf(lowerNeedle, start)
  }
  if (start < text.length) segments.push({ text: text.slice(start), match: false })
  return segments
}
