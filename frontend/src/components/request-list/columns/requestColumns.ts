import type { TableColumn } from '@/components/ui/types'

// 基础列配置
export const baseRequestColumns: TableColumn[] = [
  {
    key: 'method',
    title: '方法',
    width: '80px',
    sortable: true,
    fixed: 'left'
  },
  {
    key: 'url',
    title: 'URL',
    sortable: true
  },
  {
    key: 'status',
    title: '状态码',
    width: '80px',
    sortable: true
  },
  {
    key: 'duration',
    title: '耗时',
    width: '80px',
    sortable: true
  },
  {
    key: 'time',
    title: '时间',
    width: '100px',
    sortable: true
  }
]

// 完整列配置（包含所有可用列）
export const fullRequestColumns: TableColumn[] = [
  ...baseRequestColumns,
  {
    key: 'host',
    title: '主机',
    width: '150px',
    sortable: true
  },
  {
    key: 'contentType',
    title: '内容类型',
    width: '120px',
    sortable: true
  },
  {
    key: 'size',
    title: '大小',
    width: '80px',
    sortable: true
  },
  {
    key: 'userAgent',
    title: 'User-Agent',
    width: '200px'
  },
  {
    key: 'actions',
    title: '操作',
    width: '120px',
    fixed: 'right'
  }
]

// 自适应列配置（基于容器宽度）
export const getAdaptiveColumns = (width: number): TableColumn[] => {
  if (width < 300) {
    // 最小宽度：只显示方法、URL片段、状态码
    return [
      {
        key: 'method',
        title: '方法',
        width: '60px',
        sortable: true
      },
      {
        key: 'url',
        title: 'URL'
      },
      {
        key: 'status',
        title: '状态',
        width: '60px',
        sortable: true
      }
    ]
  }
  
  if (width < 500) {
    // 紧凑宽度：基础列
    return [
      {
        key: 'method',
        title: '方法',
        width: '70px',
        sortable: true
      },
      {
        key: 'url',
        title: 'URL'
      },
      {
        key: 'status',
        title: '状态码',
        width: '70px',
        sortable: true
      },
      {
        key: 'duration',
        title: '耗时',
        width: '70px',
        sortable: true
      },
      {
        key: 'time',
        title: '时间',
        width: '90px',
        sortable: true
      }
    ]
  }
  
  if (width < 700) {
    // 标准宽度：添加主机名和大小
    return [
      ...baseRequestColumns,
      {
        key: 'host',
        title: '主机',
        width: '120px',
        sortable: true
      },
      {
        key: 'size',
        title: '大小',
        width: '70px',
        sortable: true
      }
    ]
  }
  
  if (width < 900) {
    // 扩展宽度：添加内容类型
    return [
      ...baseRequestColumns,
      {
        key: 'host',
        title: '主机',
        width: '120px',
        sortable: true
      },
      {
        key: 'contentType',
        title: '内容类型',
        width: '100px',
        sortable: true
      },
      {
        key: 'size',
        title: '大小',
        width: '70px',
        sortable: true
      }
    ]
  }
  
  // 完整宽度：显示所有列
  return fullRequestColumns
}

// 重放历史专用列配置
export const replayHistoryColumns: TableColumn[] = [
  {
    key: 'index',
    title: '序号',
    width: '60px',
    fixed: 'left'
  },
  {
    key: 'method',
    title: '方法',
    width: '80px',
    sortable: true
  },
  {
    key: 'url',
    title: 'URL',
    sortable: true
  },
  {
    key: 'status',
    title: '状态码',
    width: '80px',
    sortable: true
  },
  {
    key: 'duration',
    title: '耗时',
    width: '80px',
    sortable: true
  },
  {
    key: 'replayTime',
    title: '重放时间',
    width: '120px',
    sortable: true
  },
  {
    key: 'actions',
    title: '操作',
    width: '120px',
    fixed: 'right'
  }
]

// 原始请求列表专用列配置
export const originalRequestColumns: TableColumn[] = [
  {
    key: 'method',
    title: '方法',
    width: '80px',
    sortable: true,
    fixed: 'left'
  },
  {
    key: 'url',
    title: 'URL',
    sortable: true
  },
  {
    key: 'status',
    title: '状态码',
    width: '80px',
    sortable: true
  },
  {
    key: 'duration',
    title: '耗时',
    width: '80px',
    sortable: true
  },
  {
    key: 'size',
    title: '大小',
    width: '80px',
    sortable: true
  },
  {
    key: 'time',
    title: '时间',
    width: '120px',
    sortable: true
  },
  {
    key: 'actions',
    title: '操作',
    width: '100px',
    fixed: 'right'
  }
]