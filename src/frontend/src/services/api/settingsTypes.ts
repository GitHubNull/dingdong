/**
 * 设置通信层类型：与后端 commands/settings.rs 的 DTO 对齐。
 * 五类分层配置（scope/intercept/traffic/mock/proxyAuto）由后端整份 YAML 校验，
 * 前端以 unknown 透传，具体形状由各模块自己的类型文件约束。
 */

export type UiLanguage = 'zh-CN' | 'en-US'

export interface CodeFontSettings {
  family: string
  size: number
  lineHeight: number
}

export type StartupSoundPreset = 'moyeBell' | 'clearDingdong' | 'nightChime'

export interface StartupSoundSettings {
  enabled: boolean
  preset: StartupSoundPreset
}

export type StartupAnimationStyle = 'modern' | 'elegant' | 'playful'

export interface StartupAnimationSettings {
  enabled: boolean
  style: StartupAnimationStyle
}

export type ThemeMode = 'light' | 'dark'
export type ToolbarAlignment = 'left' | 'center' | 'right'

export interface TrafficMonitorSettings {
  /** 状态栏流量心电图开关；缺省按 true 处理。 */
  enabled: boolean
  /** 采样间隔（毫秒），范围 1500–15000，默认 5000。 */
  intervalMs: number
}

export type DatetimeFormatMode = 'auto' | 'manual'

export interface DatetimeSettings {
  /** auto=按系统地区自动选格式（默认）；manual=固定使用 pattern。 */
  mode: DatetimeFormatMode
  /** manual 模式的格式模板（YYYY MM DD HH hh mm ss SSS SSSS A a 占位符）。 */
  pattern: string
}

export interface UiSettings {
  version: number
  language: UiLanguage
  codeFont: CodeFontSettings
  showSessionEntry: boolean
  showAuthzEntry: boolean
  showPipelineEntry: boolean
  repeaterAutoJump: boolean
  onboardingCompleted: boolean
  startupSound: StartupSoundSettings
  startupAnimation: StartupAnimationSettings
  theme: ThemeMode
  toolbarAlignment: ToolbarAlignment
  /** 报文语法高亮开关；后端旧文件缺字段时按默认 true 加载。 */
  syntaxHighlight: boolean
  /** 列表请求方法高亮开关；后端旧文件缺字段时按默认 true 加载。 */
  methodHighlight: boolean
  /** 列表响应状态码高亮开关；后端旧文件缺字段时按默认 true 加载。 */
  statusCodeHighlight: boolean
  /** 状态栏流量心电图；后端旧文件缺字段时按默认开启、5000ms 采样加载。 */
  trafficMonitor: TrafficMonitorSettings
  /** 系统 WebView 原生右键菜单开关；后端旧文件缺字段时按默认 false（禁用）加载。 */
  nativeContextMenu: boolean
  /** 日期时间显示与导出文件名格式；后端旧文件缺字段时按 auto + 中国标准格式加载。 */
  datetime: DatetimeSettings
}

export interface ShortcutBindingData {
  combo: string
  global: boolean
}

export interface ShortcutsData {
  version: number
  builtin: Record<string, ShortcutBindingData>
  plugin: Record<string, ShortcutBindingData>
}

export type ScopedKind =
  | 'scope'
  | 'intercept'
  | 'traffic'
  | 'mock'
  | 'proxyAuto'
  | 'session'
  | 'environment'
  | 'pipeline'
export type SettingsScope = 'user' | 'project'
export type SettingsExportScope = SettingsScope | 'all'

export interface ScopedSettingsDto {
  /** 用户级文件内容；缺失或非法时为 null。 */
  user: unknown | null
  /** 工程级覆盖内容；无覆盖或非法时为 null。 */
  project: unknown | null
  /** 运行时有效值：工程级 ?? 用户级 ?? 默认。 */
  effective: unknown
  defaults: unknown
  warnings: string[]
}

export interface SettingsExportResult {
  path: string
  warnings: string[]
}

export interface SettingsImportResult {
  applied: string[]
  warnings: string[]
}