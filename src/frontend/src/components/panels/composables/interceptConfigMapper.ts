import {
  defaultInterceptConfig,
  type InterceptConfig,
  type InterceptHttpRule,
  type InterceptRuleSection
} from '@/services/api'

const cloneRule = (rule: InterceptHttpRule): InterceptHttpRule => ({ ...rule })

const mergeSection = (
  section: Partial<InterceptRuleSection> | undefined,
  fallback: InterceptRuleSection
): InterceptRuleSection => {
  const rules = section?.rules
  return {
    enabled: section?.enabled ?? fallback.enabled,
    rules: Array.isArray(rules)
      ? rules.map(rule => ({ ...rule, id: rule.id ?? '', condition: rule.condition ?? '' }))
      : []
  }
}

/** 后端返回的 camelCase 配置直接映射，缺失字段回落到默认值。 */
export function normalizeInterceptConfig(raw: Partial<InterceptConfig> | null | undefined): InterceptConfig {
  const fallback = defaultInterceptConfig()
  return {
    version: raw?.version ?? fallback.version,
    request: mergeSection(raw?.request, fallback.request),
    response: mergeSection(raw?.response, fallback.response),
    websocket: {
      interceptClientToServer:
        raw?.websocket?.interceptClientToServer ?? fallback.websocket.interceptClientToServer,
      interceptServerToClient:
        raw?.websocket?.interceptServerToClient ?? fallback.websocket.interceptServerToClient,
      onlyInScope: raw?.websocket?.onlyInScope ?? fallback.websocket.onlyInScope
    },
    editing: {
      updateContentLengthOnRequest:
        raw?.editing?.updateContentLengthOnRequest ?? fallback.editing.updateContentLengthOnRequest,
      updateContentLengthOnResponse:
        raw?.editing?.updateContentLengthOnResponse ?? fallback.editing.updateContentLengthOnResponse
    },
    startup: raw?.startup ?? fallback.startup
  }
}

export function cloneInterceptConfig(config: InterceptConfig): InterceptConfig {
  return {
    version: config.version,
    request: { enabled: config.request.enabled, rules: config.request.rules.map(cloneRule) },
    response: { enabled: config.response.enabled, rules: config.response.rules.map(cloneRule) },
    websocket: { ...config.websocket },
    editing: { ...config.editing },
    startup: config.startup
  }
}
