// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import type { RequestItem } from '@/services/api'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return {
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
    createI18n: () => ({ global: { t, locale: { value: 'zh-CN' } }, install: () => {} })
  }
})

import {
  ORIGINAL_REQUEST_SORT_STORAGE_KEY,
  useOriginalRequestSorting
} from './useOriginalRequestSorting'

function req(id: string, patch: Record<string, unknown> = {}): RequestItem {
  return {
    id,
    method: 'GET',
    host: 'h.test',
    path: '/p',
    url: 'http://h.test/p',
    statusCode: 200,
    timestamp: '2026-01-01T00:00:00Z',
    responseTime: 0,
    requestSize: 0,
    responseSize: 0,
    contentType: '',
    ...patch
  } as unknown as RequestItem
}

beforeEach(() => {
  localStorage.clear()
})

describe('useOriginalRequestSorting', () => {
  it('cycles asc → desc → default and persists the state', () => {
    const requests = ref([
      req('a', { method: 'POST' }),
      req('b', { method: 'DELETE' }),
      req('c', { method: 'GET' })
    ])
    const sortableColumns = computed(() => ['displayIndex', 'method', 'statusCode'])
    const { sortedRequests, updateSort, sortConfig, getSortIcon } = useOriginalRequestSorting(requests, {
      sortableColumns
    })

    // 默认按显示序号降序：最大序号（最新加入）置顶
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(getSortIcon('method')).toBeTruthy()
    expect(getSortIcon('displayIndex')).toBeTruthy()
    expect(getSortIcon('host')).toBeNull()

    updateSort('method')
    expect(sortConfig.value).toEqual({ field: 'method', order: 'asc' })
    expect(sortedRequests.value.map((r) => r.method)).toEqual(['DELETE', 'GET', 'POST'])
    expect(JSON.parse(localStorage.getItem(ORIGINAL_REQUEST_SORT_STORAGE_KEY) || '{}'))
      .toEqual({ field: 'method', order: 'asc' })

    updateSort('method')
    expect(sortConfig.value.order).toBe('desc')
    expect(sortedRequests.value.map((r) => r.method)).toEqual(['POST', 'GET', 'DELETE'])

    updateSort('method')
    expect(sortConfig.value).toEqual({ field: '', order: null })
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(localStorage.getItem(ORIGINAL_REQUEST_SORT_STORAGE_KEY)).toBeNull()
  })

  it('sorts by stable display index and defaults to the largest number first', () => {
    const all = [
      req('a', { method: 'POST' }),
      req('b', { method: 'DELETE' }),
      req('c', { method: 'GET' })
    ]
    const requests = ref(all)
    const displayIndex = new Map<string, number>([['a', 1], ['b', 2], ['c', 3]])
    const sortableColumns = computed(() => ['displayIndex', 'method'])
    const { sortedRequests, updateSort } = useOriginalRequestSorting(requests, {
      sortableColumns,
      getDisplayIndex: (request) => displayIndex.get(String(request.id)) ?? 0
    })

    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'b', 'a'])

    updateSort('displayIndex')
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['a', 'b', 'c'])
    updateSort('displayIndex')
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'b', 'a'])
    updateSort('displayIndex')
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'b', 'a'])

    // 过滤掉中间项后，显示序号保持稳定（a=1, c=3），默认仍最大序号置顶
    requests.value = [all[0], all[2]]
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'a'])

    updateSort('method')
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['c', 'a'])
  })

  it('restores a stored sort and compares numbers and timestamps by value', async () => {
    localStorage.setItem(ORIGINAL_REQUEST_SORT_STORAGE_KEY, JSON.stringify({
      field: 'statusCode',
      order: 'asc'
    }))
    const requests = ref([
      req('a', { statusCode: 100 }),
      req('b', { statusCode: 9 }),
      req('c', { statusCode: 500 })
    ])
    const sortableColumns = ref(['statusCode', 'timestamp'])
    const { sortedRequests, updateSort } = useOriginalRequestSorting(requests, { sortableColumns })

    expect(sortedRequests.value.map((r) => r.statusCode)).toEqual([9, 100, 500])

    updateSort('timestamp')
    await nextTick()
    requests.value = [
      req('x', { timestamp: '2026-01-03T00:00:00Z' }),
      req('y', { timestamp: '2026-01-01T00:00:00Z' }),
      req('z', { timestamp: '2026-01-02T00:00:00Z' })
    ]
    expect(sortedRequests.value.map((r) => r.id)).toEqual(['y', 'z', 'x'])
  })

  it('clears the sort when the sorted column becomes hidden and ignores unknown fields', async () => {
    localStorage.setItem(ORIGINAL_REQUEST_SORT_STORAGE_KEY, JSON.stringify({
      field: 'notSortable',
      order: 'asc'
    }))
    const sortableColumns = ref(['method', 'statusCode'])
    const { sortConfig, updateSort } = useOriginalRequestSorting(ref([req('a')]), { sortableColumns })
    expect(sortConfig.value.field).toBe('')

    updateSort('method')
    expect(sortConfig.value.field).toBe('method')
    sortableColumns.value = ['statusCode']
    await nextTick()
    expect(sortConfig.value).toEqual({ field: '', order: null })
    expect(localStorage.getItem(ORIGINAL_REQUEST_SORT_STORAGE_KEY)).toBeNull()
  })
})
