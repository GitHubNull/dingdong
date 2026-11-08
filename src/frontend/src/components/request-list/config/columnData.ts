import { i18n } from '@/i18n'
import type { ColumnDefinition } from './columnTypes'

export const REQUEST_COLUMNS: ColumnDefinition[] = [
  // 按重要性级别重新组织的20个字段 - 实现智能宽度管理
  
  // === 核心字段 (冻结 + 必显) ===
  { 
    key: 'dataSequence', 
    label: '序列',
    width: 80, 
    minWidth: 60, 
    compactWidth: 60,
    className: 'data-seq-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求在列表中的顺序编号',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'method', 
    label: '方法', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 50,
    className: 'method-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: 'HTTP请求方法 (GET, POST, PUT, DELETE等)',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'host', 
    label: '主机', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'host-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '目标服务器的主机名或域名',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'url', 
    label: 'URL', 
    width: 250, 
    minWidth: 120, 
    compactWidth: 180,
    className: 'url-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求的URL路径和查询参数',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'statusCode', 
    label: '状态码', 
    width: 76,
    minWidth: 50, 
    compactWidth: 60,
    className: 'status-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: 'HTTP响应状态码',
    defaultVisible: true,
    priority: 'core',
    frozen: true
  },
  { 
    key: 'responseLength', 
    label: '长度', 
    width: 80, 
    minWidth: 60, 
    compactWidth: 70,
    className: 'length-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '响应内容的字节大小',
    defaultVisible: true,
    priority: 'core'
  },
  { 
    key: 'dateTime', 
    label: '时间', 
    width: 140, 
    minWidth: 100, 
    compactWidth: 120,
    className: 'datetime-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'minimal',
    description: '请求发生的日期和时间',
    defaultVisible: true,
    priority: 'core'
  },

  // === 重要字段 ===
  { 
    key: 'targetPort', 
    label: '端口', 
    width: 70, 
    minWidth: 50, 
    compactWidth: 60,
    className: 'port-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '目标服务器的端口号',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'contentType', 
    label: '媒体', 
    width: 100, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'type-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '响应的MIME类型',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'source', 
    label: '工具', 
    width: 90, 
    minWidth: 60, 
    compactWidth: 70,
    className: 'source-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '记录来源工具（proxy 代理 / websocket 握手）',
    defaultVisible: false,
    priority: 'secondary'
  },
  { 
    key: 'isTLS', 
    label: 'TLS', 
    width: 60, 
    minWidth: 40, 
    compactWidth: 50,
    className: 'tls-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '是否使用HTTPS/TLS加密连接',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'ipAddress', 
    label: 'IP', 
    width: 100, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'ip-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '目标服务器的IP地址',
    defaultVisible: true,
    priority: 'important'
  },
  { 
    key: 'fileExtension', 
    label: '扩展名', 
    width: 76,
    minWidth: 50, 
    compactWidth: 60,
    className: 'ext-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'compact',
    description: '请求URL中的文件扩展名',
    defaultVisible: true,
    priority: 'important'
  },

  // === 次要字段 ===
  { 
    key: 'hasParams', 
    label: '参数', 
    width: 60,
    minWidth: 40, 
    compactWidth: 45,
    className: 'params-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'standard',
    description: '请求是否包含查询参数或POST数据',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'isModified', 
    label: '已编辑', 
    width: 76,
    minWidth: 40, 
    compactWidth: 45,
    className: 'modified-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'standard',
    description: '请求是否在代理过程中被修改',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'note', 
    label: '备注', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'notes-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '用户添加的自定义备注信息',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'cookies', 
    label: 'Cookie', 
    width: 120, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'cookie-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: 'Cookie信息',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'listenPort', 
    label: '监听端口', 
    width: 90,
    minWidth: 50, 
    compactWidth: 60,
    className: 'listen-port-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '代理服务器监听端口',
    defaultVisible: true,
    priority: 'secondary'
  },
  { 
    key: 'pageTitle', 
    label: '标题', 
    width: 90, 
    minWidth: 60, 
    compactWidth: 80,
    className: 'title-cell', 
    sortable: false, 
    resizable: true, 
    visibility: 'standard',
    description: '响应页面的HTML标题',
    defaultVisible: true,
    priority: 'secondary'
  },

  // === 辅助字段 ===
  { 
    key: 'startTime', 
    label: '计时器开始', 
    width: 115, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'start-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'extended',
    description: '请求开始处理的时间戳',
    defaultVisible: true,
    priority: 'auxiliary'
  },
  { 
    key: 'endTime', 
    label: '计时器结束', 
    width: 115, 
    minWidth: 80, 
    compactWidth: 100,
    className: 'end-cell', 
    sortable: true, 
    resizable: true, 
    visibility: 'extended',
    description: '请求处理完成的时间戳',
    defaultVisible: true,
    priority: 'auxiliary'
  }
]

export function getLocalizedRequestColumns(): ColumnDefinition[] {
  const t = i18n.global.t
  return REQUEST_COLUMNS.map(column => ({
    ...column,
    label: t(`request.columns.${column.key}`),
    description: column.description ? t(`request.columnDescriptions.${column.key}`) : undefined
  }))
}
