import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { getFilterConfig } from '@/utils/filterConfigs'

export interface OriginalRequestFilterPayload {
  search: string
  method: string
  host: string
  statusCode: string
}

/** 原始请求列表过滤器状态；变更时把精简后的过滤条件抛给宿主。 */
export function useOriginalRequestFilters(
  onFilterChange: (filter: OriginalRequestFilterPayload) => void
) {
  const { t } = useI18n()
  const filterConfig = getFilterConfig(t, 'repeaterOriginal')

  const filters = reactive({
    search: '',
    method: '',
    host: '',
    statusCode: ''
  })

  const updateFilters = (newFilters: any) => {
    Object.assign(filters, newFilters)
  }

  const emitFilterChange = (filterData: any) => {
    onFilterChange({
      search: filterData.search,
      method: filterData.method,
      host: filterData.host,
      statusCode: filterData.statusCode
    })
  }

  return {
    filterConfig,
    filters,
    updateFilters,
    emitFilterChange
  }
}
