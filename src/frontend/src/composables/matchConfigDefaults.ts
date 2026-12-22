import { i18n } from '@/i18n'
import type { Locale } from '@/i18n/locale'
import type { MatchFilterConfig } from './requestFilterTypes'
import { MATCH_TEMPLATE_DEFAULTS } from './matchTemplates'

function currentLocale(): Locale {
  return i18n.global.locale.value as Locale
}

export function getDefaultMatchSimpleTemplate(locale: Locale = currentLocale()): string {
  return MATCH_TEMPLATE_DEFAULTS[locale].simple
}

export function getDefaultMatchYamlTemplate(locale: Locale = currentLocale()): string {
  return MATCH_TEMPLATE_DEFAULTS[locale].yaml
}

export function createDefaultMatchConfig(): MatchFilterConfig {
  return {
    enabled: false,
    mode: 'simple',
    simple: getDefaultMatchSimpleTemplate(),
    yaml: getDefaultMatchYamlTemplate()
  }
}

export function createEmptyMatchConfig(): MatchFilterConfig {
  return { enabled: false, mode: 'simple', simple: '', yaml: '' }
}

export function localizeDefaultMatchTemplates(match: MatchFilterConfig): MatchFilterConfig {
  const locale = currentLocale()
  const localize = (value: string, key: 'simple' | 'yaml'): string => {
    const localized = MATCH_TEMPLATE_DEFAULTS[locale][key]
    if (value === localized) return value
    const isKnownDefault = Object.values(MATCH_TEMPLATE_DEFAULTS).some(template => template[key] === value)
    return isKnownDefault ? localized : value
  }
  const simple = localize(match.simple, 'simple')
  const yaml = localize(match.yaml, 'yaml')
  if (simple === match.simple && yaml === match.yaml) return match
  return { ...match, simple, yaml }
}

export function activeMatchText(config: MatchFilterConfig): string {
  return config.mode === 'yaml' ? config.yaml : config.simple
}

export function countMatchRules(config: MatchFilterConfig): number {
  if (typeof config.ruleCount === 'number' && Number.isFinite(config.ruleCount) && config.ruleCount >= 0) {
    return config.ruleCount
  }
  const text = activeMatchText(config)
  if (config.mode === 'yaml') {
    return text.split(/\r?\n/).filter(line => /^\s*-\s+\S/.test(line)).length
  }
  const unique = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const stripped = line.replace(/(^|\s)#.*$/, '').trim()
    if (stripped) unique.add(stripped)
  }
  return unique.size
}
