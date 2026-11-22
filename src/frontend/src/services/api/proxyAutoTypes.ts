export type ProxyAutoHttpRuleItem =
  | 'requestHeader'
  | 'requestBody'
  | 'responseHeader'
  | 'responseBody'
  | 'requestParamName'
  | 'requestParamValue'
  | 'requestFirstLine'

export type ProxyAutoMatchType = 'literal' | 'regex'

export type ProxyAutoWsDirection = 'clientToServer' | 'serverToClient' | 'both'

export interface ProxyAutoResponseMods {
  unhideHiddenFormFields: boolean
  highlightUnhiddenFields: boolean
  enableDisabledFormFields: boolean
  removeInputLengthLimits: boolean
  removeJsFormValidation: boolean
  removeAllJavascript: boolean
  removeObjectTags: boolean
  convertHttpsLinksToHttp: boolean
  removeSecureCookieFlag: boolean
}

export interface ProxyAutoHttpRule {
  id: string
  enabled: boolean
  item: ProxyAutoHttpRuleItem
  name: string
  matchExpression: string
  replaceExpression: string
  matchType: ProxyAutoMatchType
  comment: string
}

export interface ProxyAutoWsRule {
  id: string
  enabled: boolean
  direction: ProxyAutoWsDirection
  matchExpression: string
  replaceExpression: string
  matchType: ProxyAutoMatchType
  comment: string
}

export interface ProxyAutoTlsEntry {
  id: string
  enabled: boolean
  host: string
  /** 空字符串 = 全部端口。 */
  port: string
  isRegex: boolean
}

export interface ProxyAutoMiscConfig {
  http10ResponsesToClient: boolean
  setConnectionCloseOnResponse: boolean
  setConnectionHeaderOnRequests: boolean
  stripProxyHeaders: boolean
  stripWebsocketExtensions: boolean
  unpackRequests: boolean
  unpackResponses: boolean
  suppressErrorMessages: boolean
  skipProxyHistory: boolean
  skipProxyHistoryOutOfScope: boolean
}

export interface ProxyAutoConfig {
  version: number
  responseMods: ProxyAutoResponseMods
  httpRules: ProxyAutoHttpRule[]
  httpOnlyInScope: boolean
  wsRules: ProxyAutoWsRule[]
  wsOnlyInScope: boolean
  tlsPassthrough: ProxyAutoTlsEntry[]
  tlsAutoAddOnFailure: boolean
  tlsApplyToOutOfScope: boolean
  misc: ProxyAutoMiscConfig
}

export type ProxyAutoTestKind = 'httpRequest' | 'httpResponse' | 'ws'

export interface ProxyAutoTestInput {
  kind: ProxyAutoTestKind
  rule: ProxyAutoHttpRule | ProxyAutoWsRule
  sampleBase64: string
  url?: string
  inScope?: boolean
  clientToServer?: boolean
}

export interface ProxyAutoTestOutput {
  resultBase64: string
  changed: boolean
  error?: string
}

export const PROXY_AUTO_CONFIG_VERSION = 1

export function defaultProxyAutoResponseMods(): ProxyAutoResponseMods {
  return {
    unhideHiddenFormFields: false,
    highlightUnhiddenFields: false,
    enableDisabledFormFields: false,
    removeInputLengthLimits: false,
    removeJsFormValidation: false,
    removeAllJavascript: false,
    removeObjectTags: false,
    convertHttpsLinksToHttp: false,
    removeSecureCookieFlag: false
  }
}

/** Burp 同款预置 HTTP 规则，全部禁用。与后端 proxy_auto/defaults.rs 保持一致。 */
export function defaultProxyAutoHttpRules(): ProxyAutoHttpRule[] {
  const preset = (
    id: string,
    name: string,
    match: string,
    replace: string,
    comment: string
  ): ProxyAutoHttpRule => ({
    id,
    enabled: false,
    item: 'requestHeader',
    name,
    matchExpression: match,
    replaceExpression: replace,
    matchType: 'regex',
    comment
  })
  return [
    preset(
      'preset-emulate-android',
      'Emulate Android',
      '^User-Agent:.*$',
      'User-Agent: Mozilla/5.0 (Linux; Android 10; Pixel)',
      '模拟 Android 设备'
    ),
    preset(
      'preset-require-non-cached',
      'Require non-cached response',
      '^If-Modified-Since:.*$',
      '',
      '删除 If-Modified-Since 头'
    ),
    preset(
      'preset-require-non-cached-etag',
      'Require non-cached response (ETag)',
      '^If-None-Match:.*$',
      '',
      '删除 If-None-Match 头'
    ),
    preset('preset-hide-referer', 'Hide Referer header', '^Referer:.*$', '', '删除 Referer 头'),
    preset(
      'preset-require-non-compressed',
      'Require non-compressed response',
      '^Accept-Encoding:.*$',
      '',
      '删除 Accept-Encoding 头'
    )
  ]
}

export function defaultProxyAutoMiscConfig(): ProxyAutoMiscConfig {
  return {
    http10ResponsesToClient: false,
    setConnectionCloseOnResponse: false,
    setConnectionHeaderOnRequests: true,
    stripProxyHeaders: true,
    stripWebsocketExtensions: true,
    unpackRequests: false,
    unpackResponses: true,
    suppressErrorMessages: false,
    skipProxyHistory: false,
    skipProxyHistoryOutOfScope: false
  }
}

export function defaultProxyAutoConfig(): ProxyAutoConfig {
  return {
    version: PROXY_AUTO_CONFIG_VERSION,
    responseMods: defaultProxyAutoResponseMods(),
    httpRules: defaultProxyAutoHttpRules(),
    httpOnlyInScope: false,
    wsRules: [],
    wsOnlyInScope: false,
    tlsPassthrough: [],
    tlsAutoAddOnFailure: false,
    tlsApplyToOutOfScope: false,
    misc: defaultProxyAutoMiscConfig()
  }
}

function normalizeHttpRule(raw: Partial<ProxyAutoHttpRule> | undefined): ProxyAutoHttpRule {
  return {
    id: raw?.id ?? '',
    enabled: raw?.enabled ?? false,
    item: raw?.item ?? 'requestHeader',
    name: raw?.name ?? '',
    matchExpression: raw?.matchExpression ?? '',
    replaceExpression: raw?.replaceExpression ?? '',
    matchType: raw?.matchType ?? 'literal',
    comment: raw?.comment ?? ''
  }
}

function normalizeWsRule(raw: Partial<ProxyAutoWsRule> | undefined): ProxyAutoWsRule {
  return {
    id: raw?.id ?? '',
    enabled: raw?.enabled ?? false,
    direction: raw?.direction ?? 'clientToServer',
    matchExpression: raw?.matchExpression ?? '',
    replaceExpression: raw?.replaceExpression ?? '',
    matchType: raw?.matchType ?? 'literal',
    comment: raw?.comment ?? ''
  }
}

function normalizeTlsEntry(raw: Partial<ProxyAutoTlsEntry> | undefined): ProxyAutoTlsEntry {
  return {
    id: raw?.id ?? '',
    enabled: raw?.enabled ?? false,
    host: raw?.host ?? '',
    port: raw?.port ?? '',
    isRegex: raw?.isRegex ?? false
  }
}

/** 空 id / 重复 id 会被替换为新 uuid，避免表格按 id 选择、切换时互相影响。 */
function dedupeIds<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.map(item => {
    if (item.id && !seen.has(item.id)) {
      seen.add(item.id)
      return item
    }
    const next = { ...item, id: crypto.randomUUID() }
    seen.add(next.id)
    return next
  })
}

/** 后端返回的 camelCase 配置直接映射，缺失字段回落到默认值。 */
export function normalizeProxyAutoConfig(
  raw: Partial<ProxyAutoConfig> | null | undefined
): ProxyAutoConfig {
  const fallback = defaultProxyAutoConfig()
  const httpRules = raw?.httpRules
  const wsRules = raw?.wsRules
  const tlsPassthrough = raw?.tlsPassthrough
  return {
    version: raw?.version ?? fallback.version,
    responseMods: { ...fallback.responseMods, ...raw?.responseMods },
    httpRules: Array.isArray(httpRules) ? dedupeIds(httpRules.map(normalizeHttpRule)) : [],
    httpOnlyInScope: raw?.httpOnlyInScope ?? fallback.httpOnlyInScope,
    wsRules: Array.isArray(wsRules) ? dedupeIds(wsRules.map(normalizeWsRule)) : [],
    wsOnlyInScope: raw?.wsOnlyInScope ?? fallback.wsOnlyInScope,
    tlsPassthrough: Array.isArray(tlsPassthrough)
      ? dedupeIds(tlsPassthrough.map(normalizeTlsEntry))
      : [],
    tlsAutoAddOnFailure: raw?.tlsAutoAddOnFailure ?? fallback.tlsAutoAddOnFailure,
    tlsApplyToOutOfScope: raw?.tlsApplyToOutOfScope ?? fallback.tlsApplyToOutOfScope,
    misc: { ...fallback.misc, ...raw?.misc }
  }
}

export function cloneProxyAutoConfig(config: ProxyAutoConfig): ProxyAutoConfig {
  return {
    version: config.version,
    responseMods: { ...config.responseMods },
    httpRules: config.httpRules.map(rule => ({ ...rule })),
    httpOnlyInScope: config.httpOnlyInScope,
    wsRules: config.wsRules.map(rule => ({ ...rule })),
    wsOnlyInScope: config.wsOnlyInScope,
    tlsPassthrough: config.tlsPassthrough.map(entry => ({ ...entry })),
    tlsAutoAddOnFailure: config.tlsAutoAddOnFailure,
    tlsApplyToOutOfScope: config.tlsApplyToOutOfScope,
    misc: { ...config.misc }
  }
}

export function countProxyAutoEnabledRules(config: ProxyAutoConfig): number {
  return config.httpRules.filter(rule => rule.enabled).length +
    config.wsRules.filter(rule => rule.enabled).length
}
