/**
 * 流水线节点类型全集（37 种）：与后端 pipeline/node_kind.rs 的 serde camelCase 对齐。
 * 独立成文件避免 pipelineTypes.ts 超行数门禁；pipelineTypes.ts 从此处 re-export。
 */

export type PipelineNodeKind =
  // 旧 11 节点
  | 'inject'
  | 'extract'
  | 'template'
  | 'decode'
  | 'encode'
  | 'decrypt'
  | 'encrypt'
  | 'hash'
  | 'goScript'
  | 'debug'
  | 'comment'
  // 图边界锚点（自动维护，每图至多一个，不可删除）
  | 'hookIn'
  | 'hookOut'
  // 功能
  | 'function'
  | 'switch'
  | 'change'
  | 'range'
  | 'textTemplate'
  | 'delay'
  | 'trigger'
  | 'exec'
  | 'filter'
  | 'timeRange'
  // 网络
  | 'httpIn'
  | 'httpResponse'
  | 'httpRequest'
  // 序列化
  | 'split'
  | 'join'
  | 'sort'
  | 'batch'
  // 解析
  | 'csv'
  | 'html'
  | 'json'
  | 'xml'
  | 'yaml'
  // 存储
  | 'fileWrite'
  | 'fileRead'

export const NODE_KINDS: PipelineNodeKind[] = [
  'inject',
  'extract',
  'template',
  'decode',
  'encode',
  'decrypt',
  'encrypt',
  'hash',
  'goScript',
  'debug',
  'comment',
  'hookIn',
  'hookOut',
  'function',
  'switch',
  'change',
  'range',
  'textTemplate',
  'delay',
  'trigger',
  'exec',
  'filter',
  'timeRange',
  'httpIn',
  'httpResponse',
  'httpRequest',
  'split',
  'join',
  'sort',
  'batch',
  'csv',
  'html',
  'json',
  'xml',
  'yaml',
  'fileWrite',
  'fileRead'
]
