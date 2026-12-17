/**
 * 环境变量通信层类型：与后端 environment/model.rs 的 serde camelCase 形状对齐。
 * 配置整份经泛型 get/save_scoped_settings（kind=environment）读写；
 * YAML 导出/导入与 Go 脚本试算走 3 个专用命令。
 */

import type { ScopedSettingsDto } from './settingsTypes'

export type EnvironmentMode = 'simple' | 'advanced'
export type EnvVarType = 'all' | 'text' | 'number'
export type EnvAutoUpdate =
  | 'none'
  | 'uuid'
  | 'timestamp'
  | 'sha1OfTimestamp'
  | 'randomNumber'
  | 'randomText'
  | 'incrementNumber'
  | 'goScript'

export interface EnvScopes {
  history: boolean
  repeater: boolean
  intruder: boolean
  authz: boolean
}

export interface EnvVariable {
  id: string
  name: string
  type: EnvVarType
  autoUpdateType: EnvAutoUpdate
  length: number
  defaultValue: string
  value: string
  script: string
  description: string
  enabled: boolean
  persistent: boolean
}

export interface EnvEnvironment {
  id: string
  name: string
  variables: EnvVariable[]
}

export interface EnvironmentConfig {
  version: number
  mode: EnvironmentMode
  scopes: EnvScopes
  variables: EnvVariable[]
  environments: EnvEnvironment[]
  activeEnvironmentId?: string | null
}

export interface EnvironmentImportOutcome {
  importedArgs: number
  skippedArgs: number
  importedEnvironments: number
  skippedEnvironments: number
  config: ScopedSettingsDto
}

export interface EnvironmentScriptTestResult {
  value: string
  stderr: string
  durationMs: number
}

export type EnvScopeKey = keyof EnvScopes

export const ENVIRONMENT_MODES: EnvironmentMode[] = ['simple', 'advanced']
export const ENV_VAR_TYPES: EnvVarType[] = ['all', 'text', 'number']
export const ENV_AUTO_UPDATE_TYPES: EnvAutoUpdate[] = [
  'none',
  'uuid',
  'timestamp',
  'sha1OfTimestamp',
  'randomNumber',
  'randomText',
  'incrementNumber',
  'goScript'
]
export const ENV_SCOPE_KEYS: EnvScopeKey[] = ['history', 'repeater', 'intruder', 'authz']

export const ENV_VAR_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
export const MAX_RANDOM_LENGTH = 4096
export const MAX_VARIABLE_NAME_LEN = 128
export const MAX_DESCRIPTION_LEN = 1024
export const MAX_VARIABLES_PER_LIST = 1000
export const MAX_ENVIRONMENTS = 200

export function autoUpdateNeedsLength(kind: EnvAutoUpdate): boolean {
  return kind === 'randomNumber' || kind === 'randomText'
}

export function newEnvironmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `env-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function createEnvVariable(overrides: Partial<EnvVariable> = {}): EnvVariable {
  return {
    id: newEnvironmentId(),
    name: '',
    type: 'all',
    autoUpdateType: 'none',
    length: 16,
    defaultValue: '',
    value: '',
    script: '',
    description: '',
    enabled: true,
    persistent: true,
    ...overrides
  }
}

export function createEnvEnvironment(name: string): EnvEnvironment {
  return { id: newEnvironmentId(), name, variables: [] }
}

export function defaultEnvironmentConfig(): EnvironmentConfig {
  return {
    version: 1,
    mode: 'simple',
    scopes: { history: true, repeater: true, intruder: false, authz: false },
    variables: [],
    environments: [],
    activeEnvironmentId: null
  }
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : value == null ? fallback : String(value)
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function clampLength(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num) || num <= 0) return 16
  return Math.min(MAX_RANDOM_LENGTH, Math.round(num))
}

function normalizeVariable(raw: unknown): EnvVariable {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const type = ENV_VAR_TYPES.includes(source.type as EnvVarType)
    ? (source.type as EnvVarType)
    : 'all'
  const autoUpdateType = ENV_AUTO_UPDATE_TYPES.includes(source.autoUpdateType as EnvAutoUpdate)
    ? (source.autoUpdateType as EnvAutoUpdate)
    : 'none'
  return {
    id: str(source.id) || newEnvironmentId(),
    name: str(source.name),
    type,
    autoUpdateType,
    length: clampLength(source.length),
    defaultValue: str(source.defaultValue),
    value: str(source.value),
    script: str(source.script),
    description: str(source.description),
    enabled: bool(source.enabled, true),
    persistent: bool(source.persistent, true)
  }
}

function normalizeVariables(raw: unknown): EnvVariable[] {
  if (!Array.isArray(raw)) return []
  return raw.map(normalizeVariable)
}

function normalizeEnvironment(raw: unknown, index: number): EnvEnvironment {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const name = str(source.name).trim() || `环境 ${index + 1}`
  return {
    id: str(source.id) || newEnvironmentId(),
    name,
    variables: normalizeVariables(source.variables)
  }
}

export function normalizeEnvironmentConfig(raw: unknown): EnvironmentConfig {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const scopesRaw = (source.scopes && typeof source.scopes === 'object'
    ? source.scopes
    : {}) as Record<string, unknown>
  const defaults = defaultEnvironmentConfig()
  const environments = Array.isArray(source.environments)
    ? source.environments.map(normalizeEnvironment)
    : []
  const requestedActive = str(source.activeEnvironmentId)
  const activeEnvironmentId =
    environments.find((env) => env.id === requestedActive)?.id ?? environments[0]?.id ?? null
  return {
    version: 1,
    mode: source.mode === 'advanced' ? 'advanced' : 'simple',
    scopes: {
      history: bool(scopesRaw.history, defaults.scopes.history),
      repeater: bool(scopesRaw.repeater, defaults.scopes.repeater),
      intruder: bool(scopesRaw.intruder, defaults.scopes.intruder),
      authz: bool(scopesRaw.authz, defaults.scopes.authz)
    },
    variables: normalizeVariables(source.variables),
    environments,
    activeEnvironmentId
  }
}

/** 与后端校验一致的变量名规则提示（返回错误文案，空串表示合法）。 */
export function validateVariableName(
  name: string,
  existingNames: string[],
  originalName?: string
): 'required' | 'invalid' | 'duplicate' | 'tooLong' | null {
  const trimmed = name.trim()
  if (!trimmed) return 'required'
  if (trimmed.length > MAX_VARIABLE_NAME_LEN) return 'tooLong'
  if (!ENV_VAR_NAME_PATTERN.test(trimmed)) return 'invalid'
  if (trimmed !== originalName && existingNames.includes(trimmed)) return 'duplicate'
  return null
}

export function environmentEffectiveVariables(config: EnvironmentConfig): EnvVariable[] {
  if (config.mode === 'simple') return config.variables
  const active =
    config.environments.find((env) => env.id === config.activeEnvironmentId) ??
    config.environments[0]
  return active?.variables ?? []
}
