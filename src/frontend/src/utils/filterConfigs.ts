import type { ComposerTranslation } from 'vue-i18n'

// 不同页面的过滤器配置（文案随当前语言生成）
export function createFilterConfigs(t: ComposerTranslation) {
  return {
    // 重放器原始请求列表的过滤器配置 - 简化版
    repeaterOriginal: {
      searchPlaceholder: t('repeater.filter.searchUrlPlaceholder'),
      showMethodFilter: true,
      showAdvancedFilters: true,
      showHostFilter: true,
      showStatusCodeFilter: true,
      showContentTypeFilter: false,
      showQuickFilters: false,
      hostPlaceholder: t('repeater.filter.hostPlaceholder')
    },

    // 重放器历史记录的过滤器配置 - 简化版
    repeaterHistory: {
      searchPlaceholder: t('repeater.filter.searchHistoryPlaceholder'),
      showMethodFilter: true,
      showAdvancedFilters: true,
      showHostFilter: true,
      showStatusCodeFilter: true,
      showSuccessFilter: false,
      showTimeRangeFilter: false,
      showQuickFilters: false,
      statusCodePlaceholder: t('repeater.filter.statusPlaceholder')
    },

    // 简化的搜索配置
    simple: {
      searchPlaceholder: t('repeater.filter.simpleSearchPlaceholder'),
      showMethodFilter: false,
      showAdvancedFilters: false,
      showQuickFilters: false
    }
  }
}

export type FilterConfigType = keyof ReturnType<typeof createFilterConfigs>

// 获取过滤器配置的工具函数
export function getFilterConfig(t: ComposerTranslation, type: FilterConfigType) {
  const configs = createFilterConfigs(t)
  return configs[type] || configs.simple
}
