import { describe, expect, it } from 'vitest'

import type { RecentProject } from '@/services/api/projectTypes'

import { filterAndSortRecentProjects, highlightSegments } from './recentProjects'

function project(name: string, path: string, lastOpenedAt: string): RecentProject {
  return { name, path, temporary: false, lastOpenedAt }
}

const items: RecentProject[] = [
  project('Alpha', '/work/alpha.ddproj', '2026-11-10T10:00:00+08:00'),
  project('bravo', '/work/bravo.ddproj', '2026-11-12T10:00:00+08:00'),
  project('Charlie', '/work/charlie.ddproj', '2026-11-11T10:00:00+08:00'),
  project('delta', '/archive/delta.ddproj', '2026-11-09T10:00:00+08:00')
]

describe('filterAndSortRecentProjects', () => {
  it('sorts by last opened descending and applies the display limit', () => {
    const result = filterAndSortRecentProjects(items, '', 'recent', 2)
    expect(result.map((item) => item.name)).toEqual(['bravo', 'Charlie'])
  })

  it('keeps the configured limit at least one', () => {
    const result = filterAndSortRecentProjects(items, '', 'recent', 0)
    expect(result).toHaveLength(1)
  })

  it('filters by name or path ignoring case', () => {
    expect(filterAndSortRecentProjects(items, 'CHAR', 'recent', 9).map((item) => item.name))
      .toEqual(['Charlie'])
    expect(filterAndSortRecentProjects(items, 'archive', 'recent', 9).map((item) => item.name))
      .toEqual(['delta'])
  })

  it('shows every match while searching even beyond the limit', () => {
    const result = filterAndSortRecentProjects(items, 'work', 'recent', 1)
    expect(result).toHaveLength(3)
  })

  it('supports oldest and name sorting', () => {
    expect(filterAndSortRecentProjects(items, '', 'oldest', 9).map((item) => item.name))
      .toEqual(['delta', 'Alpha', 'Charlie', 'bravo'])
    expect(filterAndSortRecentProjects(items, '', 'nameAsc', 9).map((item) => item.name))
      .toEqual(['Alpha', 'bravo', 'Charlie', 'delta'])
    expect(filterAndSortRecentProjects(items, '', 'nameDesc', 9).map((item) => item.name))
      .toEqual(['delta', 'Charlie', 'bravo', 'Alpha'])
  })

  it('treats blank queries as no search', () => {
    expect(filterAndSortRecentProjects(items, '   ', 'recent', 2)).toHaveLength(2)
  })
})

describe('highlightSegments', () => {
  it('returns the whole text when the query is empty', () => {
    expect(highlightSegments('Alpha', '')).toEqual([{ text: 'Alpha', match: false }])
  })

  it('marks matched ranges ignoring case', () => {
    expect(highlightSegments('Alpha Project', 'PRO')).toEqual([
      { text: 'Alpha ', match: false },
      { text: 'Pro', match: true },
      { text: 'ject', match: false }
    ])
    expect(highlightSegments('Alpha Project', 'ph')).toEqual([
      { text: 'Al', match: false },
      { text: 'ph', match: true },
      { text: 'a Project', match: false }
    ])
  })

  it('marks repeated matches', () => {
    expect(highlightSegments('abab', 'ab')).toEqual([
      { text: 'ab', match: true },
      { text: 'ab', match: true }
    ])
  })

  it('handles non-matching and Chinese text', () => {
    expect(highlightSegments('工程甲', '乙')).toEqual([{ text: '工程甲', match: false }])
    expect(highlightSegments('客户A-工程', '工程')).toEqual([
      { text: '客户A-', match: false },
      { text: '工程', match: true }
    ])
  })
})
