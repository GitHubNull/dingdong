import { i18n } from '@/i18n'
import type { ScopeConfig, ScopeRule } from '@/services/api'

export type ScopeRuleKind = 'includes' | 'excludes'

export interface PasteScopeResult {
  rules: ScopeRule[]
  errors: string[]
}

export function createScopeRuleId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `scope-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function createScopeRule(prefix = '', id = createScopeRuleId()): ScopeRule {
  return {
    id,
    enabled: true,
    prefix,
    includeSubdomains: false,
    protocol: '',
    hostOrIpRange: '',
    port: '',
    file: ''
  }
}

export function createEmptyScopeConfig(): ScopeConfig {
  return { version: 1, advancedControl: false, includes: [], excludes: [] }
}

export function cloneScopeRule(rule: ScopeRule): ScopeRule {
  return {
    id: rule.id,
    enabled: rule.enabled,
    prefix: rule.prefix,
    includeSubdomains: rule.includeSubdomains,
    protocol: rule.protocol,
    hostOrIpRange: rule.hostOrIpRange,
    port: rule.port,
    file: rule.file
  }
}

export function cloneScopeConfig(config: ScopeConfig): ScopeConfig {
  return {
    version: config.version,
    advancedControl: config.advancedControl,
    includes: config.includes.map(cloneScopeRule),
    excludes: config.excludes.map(cloneScopeRule)
  }
}

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return null
    return url
  } catch {
    return null
  }
}

export function parsePastedUrls(
  text: string,
  idFactory: () => string = createScopeRuleId
): PasteScopeResult {
  const rules: ScopeRule[] = []
  const errors: string[] = []
  text.split(/\r?\n/).forEach((rawLine, index) => {
    const value = rawLine.trim()
    if (!value) return
    const url = parseHttpUrl(value)
    if (!url) {
      errors.push(i18n.global.t('target.scopeRules.invalidLine', { n: index + 1, value }))
      return
    }
    rules.push(createScopeRule(url.toString(), idFactory()))
  })
  return { rules, errors }
}

function validateRegex(pattern: string): boolean {
  if (!pattern) return true
  try {
    new RegExp(`^(?:${pattern})$`)
    return true
  } catch {
    return false
  }
}

export function validateScopeRule(rule: ScopeRule, advanced: boolean): string | null {
  if (!rule.enabled) return null
  if (!advanced) {
    if (!rule.prefix.trim()) return i18n.global.t('target.scopeRules.prefixEmpty')
    if (!parseHttpUrl(rule.prefix.trim())) return i18n.global.t('target.scopeRules.prefixInvalid')
    return null
  }
  const fields: Array<[keyof Pick<ScopeRule, 'protocol' | 'port' | 'file'>, string]> = [
    ['protocol', 'Protocol'],
    ['port', 'Port'],
    ['file', 'File']
  ]
  for (const [key, label] of fields) {
    if (!validateRegex(rule[key])) return i18n.global.t('target.scopeRules.invalidRegex', { label })
  }
  return null
}

export function validateScopeConfig(config: ScopeConfig): string | null {
  const groups: Array<[ScopeRuleKind, string]> = [
    ['includes', i18n.global.t('target.scopeRules.groupIncludes')],
    ['excludes', i18n.global.t('target.scopeRules.groupExcludes')]
  ]
  for (const [kind, label] of groups) {
    for (let index = 0; index < config[kind].length; index += 1) {
      const error = validateScopeRule(config[kind][index], config.advancedControl)
      if (error) return i18n.global.t('target.scopeRules.groupRule', { label, n: index + 1, error })
    }
  }
  return null
}
