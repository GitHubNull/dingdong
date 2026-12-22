import { beforeEach, describe, expect, it } from 'vitest'
import type { RequestItem } from '@/services/api'
import { httpHistoryViewStore } from './httpHistoryView'

const requests = [
  { id: '1', url: 'http://a.test/1' },
  { id: '2', url: 'http://a.test/2' }
] as unknown as RequestItem[]

beforeEach(() => {
  httpHistoryViewStore.selectedRequest.value = null
  httpHistoryViewStore.currentRequestId.value = null
  httpHistoryViewStore.selectedIds.value = new Set()
  httpHistoryViewStore.currentPage.value = 1
  httpHistoryViewStore.pageSize.value = 100
  httpHistoryViewStore.sortConfig.value = null
})

describe('httpHistoryViewStore', () => {
  it('keeps valid selection/detail and clears entries missing from the request list', () => {
    httpHistoryViewStore.selectedIds.value = new Set(['1', '2'])
    httpHistoryViewStore.currentRequestId.value = '2'
    httpHistoryViewStore.selectedRequest.value = requests[1]

    httpHistoryViewStore.pruneSelection(requests)
    expect([...httpHistoryViewStore.selectedIds.value]).toEqual(['1', '2'])
    expect(httpHistoryViewStore.currentRequestId.value).toBe('2')
    expect(httpHistoryViewStore.selectedRequest.value?.id).toBe('2')

    httpHistoryViewStore.pruneSelection([requests[0]])
    expect([...httpHistoryViewStore.selectedIds.value]).toEqual(['1'])
    expect(httpHistoryViewStore.currentRequestId.value).toBeNull()
    expect(httpHistoryViewStore.selectedRequest.value).toBeNull()
  })

  it('retains paging and sort state in memory', () => {
    httpHistoryViewStore.currentPage.value = 3
    httpHistoryViewStore.pageSize.value = 200
    httpHistoryViewStore.sortConfig.value = { column: 'statusCode', direction: 'asc' }
    expect(httpHistoryViewStore.currentPage.value).toBe(3)
    expect(httpHistoryViewStore.pageSize.value).toBe(200)
    expect(httpHistoryViewStore.sortConfig.value).toEqual({ column: 'statusCode', direction: 'asc' })
  })
})
