/**
 * 会话管理通信层类型：与后端 session/model.rs 的 serde camelCase 形状对齐。
 * 配置整份经泛型 get/save_scoped_settings（kind=session）读写，本文件只约束形状；
 * 报文解析/差异/试算/导入导出走 5 个专用命令。
 */

import type { ScopedSettingsDto } from './settingsTypes'

export type SessionLocation = 'header' | 'bodyJson' | 'bodyXml' | 'bodyForm' | 'bodyUrlencoded'
export type SessionScopeMode = 'none' | 'targetScope' | 'custom'

export interface SessionField {
  name: string
  value: string
  location: SessionLocation
  path: string
}

export interface UserSession {
  id: string
  name: string
  description: string
  group: string
  enabled: boolean
  active: boolean
  fields: SessionField[]
}

export interface SessionFieldDef {
  id: string
  fieldName: string
  position: SessionLocation
  expression: string
  remark: string
  enabled: boolean
}

export interface SessionPlan {
  id: string
  name: string
  description: string
  enabled: boolean
  domainPatterns: string[]
  fieldIds: string[]
}

export interface SessionDefaultField {
  /** 内置条目为稳定 id（builtin:<位置>:<表达式>），自定义条目为 uuid；方案可引用。 */
  id: string
  name: string
  location: SessionLocation
  expression: string
  builtin: boolean
  sortOrder: number
}

export interface SessionModules {
  repeater: boolean
  intruder: boolean
  proxy: boolean
  authz: boolean
}

export interface SessionScope {
  mode: SessionScopeMode
  customPrefixes: string[]
}

export interface SessionConfig {
  version: number
  autoReplace: boolean
  modules: SessionModules
  scope: SessionScope
  sessions: UserSession[]
  fieldDefs: SessionFieldDef[]
  plans: SessionPlan[]
  defaultFields: SessionDefaultField[]
}

export interface SessionCandidate {
  name: string
  value: string
  location: SessionLocation
  expression: string
  autoSelected: boolean
}

export type SessionMatchSource =
  | 'enabledPlan'
  | 'disabledPlan'
  | 'enabledField'
  | 'disabledField'
  | 'defaultField'

export interface SessionParseResult {
  matchSource: SessionMatchSource | null
  planName: string | null
  fallbackToAll: boolean
  candidates: SessionCandidate[]
}

export type SessionDiffStatus = 'updated' | 'unchanged' | 'new' | 'missing'

export interface SessionDiffItem {
  fieldIndex: number | null
  name: string
  location: SessionLocation
  expression: string
  oldValue: string | null
  newValue: string | null
  status: SessionDiffStatus
  selected: boolean
}

export interface SessionDiffResult {
  sessionId: string
  sessionName: string
  diffs: SessionDiffItem[]
}

export interface SessionApplyResult {
  sessionName: string
  applied: number
  request: Record<string, unknown>
}

export interface SessionImportOutcome {
  imported: number
  skipped: number
  config: ScopedSettingsDto
}

export type SessionTabKey = 'fieldDefs' | 'plans' | 'defaultFields'

export interface SessionTabImportOutcome {
  imported: number
  skipped: number
  importedFieldDefs: number
}

export const SESSION_LOCATIONS: SessionLocation[] = [
  'header',
  'bodyJson',
  'bodyXml',
  'bodyForm',
  'bodyUrlencoded'
]

export function defaultSessionConfig(): SessionConfig {
  return {
    version: 1,
    autoReplace: true,
    modules: { repeater: true, intruder: true, proxy: false, authz: false },
    scope: { mode: 'none', customPrefixes: [] },
    sessions: [],
    fieldDefs: [],
    plans: [],
    defaultFields: []
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 宽松归一：缺失/非法段回退默认，保证页面可渲染；严格校验由后端保存时执行。 */
export function normalizeSessionConfig(raw: unknown): SessionConfig {
  const base = defaultSessionConfig()
  if (!isRecord(raw)) return base
  const modules = isRecord(raw.modules) ? raw.modules : {}
  const scope = isRecord(raw.scope) ? raw.scope : {}
  return {
    version: typeof raw.version === 'number' ? raw.version : base.version,
    autoReplace: typeof raw.autoReplace === 'boolean' ? raw.autoReplace : base.autoReplace,
    modules: {
      repeater: typeof modules.repeater === 'boolean' ? modules.repeater : true,
      intruder: typeof modules.intruder === 'boolean' ? modules.intruder : true,
      proxy: typeof modules.proxy === 'boolean' ? modules.proxy : false,
      authz: typeof modules.authz === 'boolean' ? modules.authz : false
    },
    scope: {
      mode:
        scope.mode === 'targetScope' || scope.mode === 'custom' || scope.mode === 'none'
          ? scope.mode
          : 'none',
      customPrefixes: Array.isArray(scope.customPrefixes)
        ? scope.customPrefixes.filter((item): item is string => typeof item === 'string')
        : []
    },
    sessions: Array.isArray(raw.sessions) ? (raw.sessions as UserSession[]) : [],
    fieldDefs: Array.isArray(raw.fieldDefs) ? (raw.fieldDefs as SessionFieldDef[]) : [],
    plans: Array.isArray(raw.plans) ? (raw.plans as SessionPlan[]) : [],
    defaultFields: Array.isArray(raw.defaultFields)
      ? (raw.defaultFields as SessionDefaultField[])
      : []
  }
}

export function cloneSessionConfig(config: SessionConfig): SessionConfig {
  return JSON.parse(JSON.stringify(config)) as SessionConfig
}
