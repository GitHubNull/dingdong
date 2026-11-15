import type {
  BooleanOperator,
  InterceptHttpRule,
  MatchRelationship,
  MatchType
} from '@/services/api'

export type RulePhase = 'request' | 'response'

export interface FormatOption<T extends string> {
  value: T
  labelKey: string
}

const REQUEST_MATCH_TYPES: MatchType[] = [
  'domainName',
  'ipAddress',
  'protocol',
  'httpMethod',
  'url',
  'fileExtension',
  'cookieName',
  'cookieValue',
  'anyHeader',
  'body',
  'paramName',
  'paramValue',
  'contentTypeHeader',
  'listenerPort'
]

const MATCH_TYPE_LABELS: Record<MatchType, string> = {
  domainName: 'domainName',
  ipAddress: 'ipAddress',
  protocol: 'protocol',
  httpMethod: 'httpMethod',
  url: 'url',
  fileExtension: 'fileExtension',
  cookieName: 'cookieName',
  cookieValue: 'cookieValue',
  anyHeader: 'anyHeader',
  body: 'body',
  paramName: 'paramName',
  paramValue: 'paramValue',
  contentTypeHeader: 'contentTypeHeader',
  listenerPort: 'listenerPort',
  statusCode: 'statusCode',
  request: 'request'
}

const RELATIONSHIP_LABELS: Record<MatchRelationship, string> = {
  matches: 'matches',
  doesNotMatch: 'doesNotMatch',
  inTargetScope: 'inTargetScope',
  wasModified: 'wasModified',
  wasIntercepted: 'wasIntercepted'
}

export const OPERATOR_OPTIONS: FormatOption<BooleanOperator>[] = [
  { value: 'and', labelKey: 'proxy.intercept.rules.operations.and' },
  { value: 'or', labelKey: 'proxy.intercept.rules.operations.or' }
]

export function matchTypeOptions(phase: RulePhase): FormatOption<MatchType>[] {
  const types: MatchType[] =
    phase === 'response' ? [...REQUEST_MATCH_TYPES, 'statusCode', 'request'] : REQUEST_MATCH_TYPES
  return types.map(value => ({
    value,
    labelKey: `proxy.intercept.rules.matchTypes.${MATCH_TYPE_LABELS[value]}`
  }))
}

export function relationshipOptions(matchType: MatchType): FormatOption<MatchRelationship>[] {
  if (matchType === 'request') {
    return ['wasModified', 'wasIntercepted'].map(value => ({
      value: value as MatchRelationship,
      labelKey: `proxy.intercept.rules.relationships.${RELATIONSHIP_LABELS[value as MatchRelationship]}`
    }))
  }
  const values: MatchRelationship[] =
    matchType === 'url' ? ['matches', 'doesNotMatch', 'inTargetScope'] : ['matches', 'doesNotMatch']
  return values.map(value => ({
    value,
    labelKey: `proxy.intercept.rules.relationships.${RELATIONSHIP_LABELS[value]}`
  }))
}

export function relationshipNeedsCondition(relationship: MatchRelationship): boolean {
  return relationship === 'matches' || relationship === 'doesNotMatch'
}

export function defaultRule(phase: RulePhase): InterceptHttpRule {
  return {
    id: '',
    enabled: true,
    operator: 'and',
    matchType: phase === 'response' ? 'statusCode' : 'url',
    relationship: 'matches',
    condition: ''
  }
}

export function coerceRule(rule: InterceptHttpRule): InterceptHttpRule {
  const options = relationshipOptions(rule.matchType)
  const relationship = options.some(option => option.value === rule.relationship)
    ? rule.relationship
    : options[0].value
  return {
    ...rule,
    relationship,
    condition: relationshipNeedsCondition(relationship) ? rule.condition : ''
  }
}

/** 前端基础校验；Rust 专属语法（如内联 flag）交由后端最终判定。 */
export function localRegexError(condition: string): string {
  try {
    new RegExp(condition)
    return ''
  } catch (error) {
    if (/\(\?[a-zA-Z-]+[:)]/.test(condition)) return ''
    return error instanceof Error ? error.message : String(error)
  }
}
