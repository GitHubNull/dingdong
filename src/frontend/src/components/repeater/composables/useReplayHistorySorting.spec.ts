// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import {
  REPLAY_HISTORY_SORT_STORAGE_KEY,
  useReplayHistorySorting
} from './useReplayHistorySorting'

beforeEach(() => {
  localStorage.clear()
})

describe('useReplayHistorySorting', () => {
  it('persists sort changes and clears when the order is removed', () => {
    const sorting = useReplayHistorySorting()
    expect(sorting.sortState.value).toEqual({ field: '', order: null })

    sorting.handleSortChange({ field: 'duration', order: 'desc' })
    expect(sorting.sortState.value).toEqual({ field: 'duration', order: 'desc' })
    expect(JSON.parse(localStorage.getItem(REPLAY_HISTORY_SORT_STORAGE_KEY) || '{}'))
      .toEqual({ field: 'duration', order: 'desc' })

    sorting.handleSortChange({ field: '', order: null })
    expect(sorting.sortState.value).toEqual({ field: '', order: null })
    expect(localStorage.getItem(REPLAY_HISTORY_SORT_STORAGE_KEY)).toBeNull()
  })

  it('restores a valid stored sort and ignores invalid payloads', () => {
    localStorage.setItem(REPLAY_HISTORY_SORT_STORAGE_KEY, JSON.stringify({
      field: 'replayTime',
      order: 'asc'
    }))
    expect(useReplayHistorySorting().sortState.value).toEqual({ field: 'replayTime', order: 'asc' })

    localStorage.setItem(REPLAY_HISTORY_SORT_STORAGE_KEY, '{bad json')
    expect(useReplayHistorySorting().sortState.value).toEqual({ field: '', order: null })

    localStorage.setItem(REPLAY_HISTORY_SORT_STORAGE_KEY, JSON.stringify({
      field: 'replayTime',
      order: 'sideways'
    }))
    expect(useReplayHistorySorting().sortState.value).toEqual({ field: '', order: null })
  })

  it('clears the sort when the sorted column is no longer sortable/visible', () => {
    const sorting = useReplayHistorySorting()
    sorting.handleSortChange({ field: 'url', order: 'asc' })

    sorting.validateSortableFields(['method', 'statusCode'])
    expect(sorting.sortState.value).toEqual({ field: '', order: null })
    expect(localStorage.getItem(REPLAY_HISTORY_SORT_STORAGE_KEY)).toBeNull()
  })
})
