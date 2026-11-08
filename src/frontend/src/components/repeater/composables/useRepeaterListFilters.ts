import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RequestItem } from '@/services/api'
import { createDefaultFilterConfig } from '@/composables/requestFilterConfig'
import { filterRequests } from '@/composables/requestFilterUtils'
import { getFilterConfig } from '@/utils/filterConfigs'

export interface RepeaterListFilters {
  search: string
  method: string
  host: string
  statusCode: string
}

export function filterRepeaterRequests(
  requests: RequestItem[],
  filters: RepeaterListFilters
): RequestItem[] {
  return filterRequests(requests, {
    ...createDefaultFilterConfig(),
    search: filters.search || '',
    method: filters.method || '',
    host: filters.host || '',
    statusCode: filters.statusCode || ''
  })
}

export function useRepeaterListFilters(type: 'repeaterOriginal' | 'repeaterHistory') {
  const { t } = useI18n()
  const filterConfig = getFilterConfig(t, type)
  const filters = reactive<RepeaterListFilters>({
    search: '',
    method: '',
    host: '',
    statusCode: ''
  })

  const updateFilters = (value: Record<string, unknown>) => {
    filters.search = String(value.search ?? '')
    filters.method = String(value.method ?? '')
    filters.host = String(value.host ?? '')
    filters.statusCode = String(value.statusCode ?? '')
  }

  return { filterConfig, filters, updateFilters }
}
