export type BooleanOperator = 'and' | 'or'

export type MatchType =
  | 'domainName'
  | 'ipAddress'
  | 'protocol'
  | 'httpMethod'
  | 'url'
  | 'fileExtension'
  | 'cookieName'
  | 'cookieValue'
  | 'anyHeader'
  | 'body'
  | 'paramName'
  | 'paramValue'
  | 'contentTypeHeader'
  | 'listenerPort'
  | 'statusCode'
  | 'request'

export type MatchRelationship =
  | 'matches'
  | 'doesNotMatch'
  | 'inTargetScope'
  | 'wasModified'
  | 'wasIntercepted'

export interface InterceptHttpRule {
  id: string
  enabled: boolean
  operator: BooleanOperator
  matchType: MatchType
  relationship: MatchRelationship
  condition: string
}

export interface InterceptRuleSection {
  enabled: boolean
  rules: InterceptHttpRule[]
}

export interface InterceptWsConfig {
  interceptClientToServer: boolean
  interceptServerToClient: boolean
  onlyInScope: boolean
}

export interface InterceptEditingConfig {
  updateContentLengthOnRequest: boolean
  updateContentLengthOnResponse: boolean
}

export type InterceptStartupMode = 'disable' | 'enable' | 'restore'

export interface InterceptConfig {
  version: number
  request: InterceptRuleSection
  response: InterceptRuleSection
  websocket: InterceptWsConfig
  editing: InterceptEditingConfig
  startup: InterceptStartupMode
}

export const INTERCEPT_CONFIG_VERSION = 2

export function defaultInterceptConfig(): InterceptConfig {
  return {
    version: INTERCEPT_CONFIG_VERSION,
    request: { enabled: true, rules: [] },
    response: { enabled: false, rules: [] },
    websocket: {
      interceptClientToServer: true,
      interceptServerToClient: true,
      onlyInScope: false
    },
    editing: {
      updateContentLengthOnRequest: true,
      updateContentLengthOnResponse: true
    },
    startup: 'disable'
  }
}

export function countEnabledRules(config: InterceptConfig): number {
  return [...config.request.rules, ...config.response.rules].filter(rule => rule.enabled).length
}
