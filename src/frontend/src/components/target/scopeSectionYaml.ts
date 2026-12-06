import type { ScopeRule } from '@/services/api'
import type { ScopeRuleKind } from './scopeRules'

/** 目标域分区导出 YAML：固定 schema `{version, kind, rules[]}`，字符串一律 JSON 引号转义（YAML 兼容）。 */
export function scopeSectionYaml(kind: ScopeRuleKind, rules: ScopeRule[]): string {
  const lines = [`version: '1.0'`, `kind: ${kind}`, 'rules:']
  for (const rule of rules) {
    lines.push(`  - enabled: ${rule.enabled}`)
    lines.push(`    prefix: ${JSON.stringify(rule.prefix)}`)
    lines.push(`    includeSubdomains: ${rule.includeSubdomains}`)
    lines.push(`    protocol: ${JSON.stringify(rule.protocol)}`)
    lines.push(`    hostOrIpRange: ${JSON.stringify(rule.hostOrIpRange)}`)
    lines.push(`    port: ${JSON.stringify(rule.port)}`)
    lines.push(`    file: ${JSON.stringify(rule.file)}`)
  }
  return lines.join('\n') + '\n'
}

export interface ScopeMergeResult {
  rules: ScopeRule[]
  added: number
  skipped: number
}

/** 合并去重：键为 prefix.trim() 字面值（不折叠大小写），导入规则保留各自新 id。 */
export function mergeScopeRules(existing: ScopeRule[], imported: ScopeRule[]): ScopeMergeResult {
  const rules = [...existing]
  const keys = new Set(existing.map((rule) => rule.prefix.trim()))
  let added = 0
  let skipped = 0
  for (const rule of imported) {
    const key = rule.prefix.trim()
    if (!key || keys.has(key)) {
      skipped += 1
      continue
    }
    keys.add(key)
    rules.push(rule)
    added += 1
  }
  return { rules, added, skipped }
}
