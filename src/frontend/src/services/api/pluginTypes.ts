export type PluginStatus = 'stopped' | 'starting' | 'running' | 'error'

export interface PluginActionInfo {
  id: string
  title: string
  description: string
  /** 右键菜单分组名；仅 sendTarget 动作可用。 */
  group?: string | null
  sendTarget: boolean
  singleSelectionOnly: boolean
  openWorkspace: boolean
}

export interface PluginInfo {
  id: string
  name: string
  version: string
  description: string
  author: string
  hooks: string[]
  scopes: string[]
  priority: number
  enabled: boolean
  status: PluginStatus
  lastError?: string | null
  hasUi: boolean
  hasConfigSchema: boolean
  /** `ui.icon` 内置图标名；缺省时前端用名称首字符徽标兜底。 */
  icon?: string | null
  /** manifest `configSchema` 原文；无自定义 UI 的插件据此渲染兜底配置表单。 */
  configSchema?: PluginConfigSchema | null
  /** manifest 声明的可触发动作清单，可在设置页绑定为快捷键。 */
  actions: PluginActionInfo[]
}

export interface PluginLogEntry {
  seq: number
  ts: string
  stream: string
  level: string
  message: string
}

export interface PluginOutputPage {
  entries: PluginLogEntry[]
  nextCursor: number
}

export interface PluginUiBundle {
  mode?: 'inline' | 'static'
  html?: string | null
  css?: string | null
  js?: string | null
  entryUrl?: string | null
}

export interface PluginFinding {
  id: number
  severity: string
  title: string
  detail: string
}

export interface PluginPassiveResult {
  findings: PluginFinding[]
  errors: { id: number; error: string }[]
  scanned: number
}

export interface PluginSourceView {
  manifest: Record<string, any>
  source: string
}

export interface PluginConfigSchemaField {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'textarea'
  label?: string
  description?: string
  default?: unknown
  options?: string[]
}

export interface PluginConfigSchema {
  properties?: Record<string, PluginConfigSchemaField>
}
