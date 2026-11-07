import { computed, ref, type Ref } from 'vue'
import type { Component } from 'vue'
import { RiArrowDownLine, RiArrowUpDownLine, RiArrowUpLine } from '@remixicon/vue'
import type { RequestItem } from '@/services/api'
import { getFieldValueForSort } from './originalRequestFormatters'

/** 原始请求列表排序状态与排序后数据。 */
export function useOriginalRequestSorting(requests: Ref<RequestItem[]>) {
  const sortConfig = ref({ column: '', direction: 'asc' as 'asc' | 'desc' })

  const sortedRequests = computed<RequestItem[]>(() => {
    if (!sortConfig.value.column) {
      return requests.value
    }

    return [...requests.value].sort((a, b) => {
      const column = sortConfig.value.column
      let aValue = getFieldValueForSort(a, column)
      let bValue = getFieldValueForSort(b, column)

      // 处理数字类型
      if (typeof aValue === 'string' && !isNaN(Number(aValue))) {
        aValue = Number(aValue)
      }
      if (typeof bValue === 'string' && !isNaN(Number(bValue))) {
        bValue = Number(bValue)
      }

      // 处理日期类型
      if (column === 'timestamp' || column === 'replayTime') {
        aValue = new Date(aValue).getTime()
        bValue = new Date(bValue).getTime()
      }

      // 比较逻辑
      if (aValue < bValue) {
        return sortConfig.value.direction === 'asc' ? -1 : 1
      }
      if (aValue > bValue) {
        return sortConfig.value.direction === 'asc' ? 1 : -1
      }
      return 0
    })
  })

  const updateSort = (column: string) => {
    if (sortConfig.value.column === column) {
      sortConfig.value.direction = sortConfig.value.direction === 'asc' ? 'desc' : 'asc'
    } else {
      sortConfig.value.column = column
      sortConfig.value.direction = 'asc'
    }
  }

  const getSortIcon = (column: string): Component => {
    if (sortConfig.value.column !== column) {
      return RiArrowUpDownLine
    }
    return sortConfig.value.direction === 'asc' ? RiArrowUpLine : RiArrowDownLine
  }

  return {
    sortConfig,
    sortedRequests,
    updateSort,
    getSortIcon
  }
}
