// 不同页面的过滤器配置
export const filterConfigs = {
  // 代理拦截页面的过滤器配置
  proxyIntercept: {
    searchPlaceholder: '过滤URL...',
    showMethodFilter: true,
    showAdvancedFilters: true,
    showHostFilter: true,
    showStatusCodeFilter: true,
    showContentTypeFilter: true,
    showSizeFilter: true,
    showQuickFilters: true,
    hostPlaceholder: '主机名...',
    statusCodePlaceholder: '状态码...',
    quickFilters: [
      {
        key: 'errors',
        label: '错误请求',
        icon: 'fas fa-exclamation-triangle',
        filters: { statusCode: '4' }
      },
      {
        key: 'json',
        label: 'JSON请求',
        icon: 'fas fa-code',
        filters: { contentType: 'json' }
      },
      {
        key: 'images',
        label: '图片资源',
        icon: 'fas fa-image',
        filters: { contentType: 'image' }
      },
      {
        key: 'large',
        label: '大文件',
        icon: 'fas fa-database',
        filters: { minSize: 1024 }
      }
    ]
  },

  // 重放器原始请求列表的过滤器配置 - 简化版
  repeaterOriginal: {
    searchPlaceholder: '过滤URL...',
    showMethodFilter: true,
    showAdvancedFilters: true,
    showHostFilter: true,
    showStatusCodeFilter: true,
    showContentTypeFilter: false,
    showQuickFilters: false,
    hostPlaceholder: '主机名...'
  },

  // 重放器历史记录的过滤器配置 - 简化版
  repeaterHistory: {
    searchPlaceholder: '过滤重放历史...',
    showMethodFilter: true,
    showAdvancedFilters: true,
    showHostFilter: true,
    showStatusCodeFilter: true,
    showSuccessFilter: false,
    showTimeRangeFilter: false,
    showQuickFilters: false,
    statusCodePlaceholder: '状态码...'
  },

  // 简化的搜索配置
  simple: {
    searchPlaceholder: '搜索...',
    showMethodFilter: false,
    showAdvancedFilters: false,
    showQuickFilters: false
  },

  // 完整的高级配置
  advanced: {
    searchPlaceholder: '全局搜索...',
    showMethodFilter: true,
    showAdvancedFilters: true,
    showHostFilter: true,
    showStatusCodeFilter: true,
    showSuccessFilter: true,
    showTimeRangeFilter: true,
    showContentTypeFilter: true,
    showSizeFilter: true,
    showQuickFilters: true,
    hostPlaceholder: '主机名...',
    statusCodePlaceholder: '状态码...',
    quickFilters: [
      {
        key: 'errors_4xx',
        label: '4xx错误',
        icon: 'fas fa-exclamation-triangle',
        filters: { statusCode: '4' }
      },
      {
        key: 'errors_5xx',
        label: '5xx错误',
        icon: 'fas fa-times-circle',
        filters: { statusCode: '5' }
      },
      {
        key: 'post_requests',
        label: 'POST请求',
        icon: 'fas fa-paper-plane',
        filters: { method: 'POST' }
      },
      {
        key: 'json_content',
        label: 'JSON内容',
        icon: 'fas fa-code',
        filters: { contentType: 'json' }
      },
      {
        key: 'recent_24h',
        label: '24小时内',
        icon: 'fas fa-calendar-day',
        filters: { timeRange: '24h' }
      },
      {
        key: 'large_files',
        label: '大文件(>1MB)',
        icon: 'fas fa-database',
        filters: { minSize: 1024 }
      }
    ]
  }
}

// 列表配置
export const listConfigs = {
  // 请求列表的配置
  requestList: {
    showHeader: true,
    showBatchActions: true,
    showListControls: true,
    emptyText: '暂无请求数据',
    emptyHint: '请先在代理抓包页面捕获一些请求',
    columns: [
      { key: 'method', label: '方法', width: '80px', class: 'method-cell' },
      { key: 'url', label: 'URL', class: 'url-cell' },
      { key: 'status', label: '状态', width: '80px', class: 'status-cell' },
      { key: 'time', label: '时间', width: '100px', class: 'time-cell' }
    ],
    batchActions: [
      {
        key: 'delete',
        label: '删除选中',
        icon: 'fas fa-trash',
        class: 'delete-btn'
      },
      {
        key: 'replay',
        label: '发送到重放器',
        icon: 'fas fa-redo',
        class: 'repeater-btn'
      }
    ],
    listControls: [
      {
        key: 'refresh',
        label: '刷新',
        icon: 'fas fa-sync-alt'
      },
      {
        key: 'clear',
        label: '清空',
        icon: 'fas fa-trash-alt'
      }
    ],
    contextMenuActions: [
      {
        key: 'replay',
        label: '发送到重放器',
        icon: 'fas fa-redo'
      },
      {
        key: 'copy_url',
        label: '复制URL',
        icon: 'fas fa-copy'
      },
      {
        key: 'copy_curl',
        label: '复制cURL',
        icon: 'fas fa-terminal'
      },
      {
        key: 'delete',
        label: '删除',
        icon: 'fas fa-trash'
      }
    ]
  },

  // 重放历史列表的配置
  replayHistoryList: {
    showHeader: true,
    showBatchActions: true,
    showListControls: true,
    emptyText: '暂无重放历史',
    emptyHint: '选择请求并执行重放后，历史记录将显示在这里',
    columns: [
      { key: 'method', label: '方法', width: '70px', class: 'method-cell' },
      { key: 'url', label: 'URL', class: 'url-cell' },
      { key: 'status', label: '状态', width: '70px', class: 'status-cell' },
      { key: 'duration', label: '耗时', width: '80px', class: 'duration-cell' },
      { key: 'time', label: '重放时间', width: '100px', class: 'time-cell' },
      { key: 'actions', label: '操作', width: '120px', class: 'actions-cell' }
    ],
    batchActions: [
      {
        key: 'delete',
        label: '删除选中',
        icon: 'fas fa-trash',
        class: 'delete-btn'
      },
      {
        key: 'export',
        label: '导出报告',
        icon: 'fas fa-download',
        class: 'export-btn'
      }
    ],
    listControls: [
      {
        key: 'clear_all',
        label: '清空历史',
        icon: 'fas fa-trash-alt'
      }
    ],
    contextMenuActions: [
      {
        key: 'replay_again',
        label: '重新重放',
        icon: 'fas fa-redo'
      },
      {
        key: 'compare',
        label: '对比差异',
        icon: 'fas fa-code-branch'
      },
      {
        key: 'copy_response',
        label: '复制响应',
        icon: 'fas fa-copy'
      },
      {
        key: 'delete',
        label: '删除记录',
        icon: 'fas fa-trash'
      }
    ]
  }
}

// 获取过滤器配置的工具函数
export function getFilterConfig(type: keyof typeof filterConfigs) {
  return filterConfigs[type] || filterConfigs.simple
}

// 获取列表配置的工具函数
export function getListConfig(type: keyof typeof listConfigs) {
  return listConfigs[type] || listConfigs.requestList
}