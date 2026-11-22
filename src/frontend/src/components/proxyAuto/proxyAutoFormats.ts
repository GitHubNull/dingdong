import type {
  ProxyAutoHttpRule,
  ProxyAutoHttpRuleItem,
  ProxyAutoMatchType,
  ProxyAutoTlsEntry,
  ProxyAutoWsDirection,
  ProxyAutoWsRule
} from '@/services/api'

export interface Option<T extends string> {
  value: T
  labelKey: string
}

export const HTTP_RULE_ITEM_OPTIONS: Option<ProxyAutoHttpRuleItem>[] = [
  { value: 'requestHeader', labelKey: 'proxyAuto.http.items.requestHeader' },
  { value: 'requestBody', labelKey: 'proxyAuto.http.items.requestBody' },
  { value: 'responseHeader', labelKey: 'proxyAuto.http.items.responseHeader' },
  { value: 'responseBody', labelKey: 'proxyAuto.http.items.responseBody' },
  { value: 'requestParamName', labelKey: 'proxyAuto.http.items.requestParamName' },
  { value: 'requestParamValue', labelKey: 'proxyAuto.http.items.requestParamValue' },
  { value: 'requestFirstLine', labelKey: 'proxyAuto.http.items.requestFirstLine' }
]

export const MATCH_TYPE_LABEL_KEYS: Record<ProxyAutoMatchType, string> = {
  literal: 'proxyAuto.common.typeLiteral',
  regex: 'proxyAuto.common.typeRegex'
}

export const WS_DIRECTION_OPTIONS: Option<ProxyAutoWsDirection>[] = [
  { value: 'clientToServer', labelKey: 'proxyAuto.ws.directions.clientToServer' },
  { value: 'serverToClient', labelKey: 'proxyAuto.ws.directions.serverToClient' },
  { value: 'both', labelKey: 'proxyAuto.ws.directions.both' }
]

export function newHttpRule(): ProxyAutoHttpRule {
  return {
    id: crypto.randomUUID(),
    enabled: true,
    item: 'requestHeader',
    name: '',
    matchExpression: '',
    replaceExpression: '',
    matchType: 'literal',
    comment: ''
  }
}

export function newWsRule(): ProxyAutoWsRule {
  return {
    id: crypto.randomUUID(),
    enabled: true,
    direction: 'clientToServer',
    matchExpression: '',
    replaceExpression: '',
    matchType: 'literal',
    comment: ''
  }
}

export function newTlsEntry(): ProxyAutoTlsEntry {
  return { id: crypto.randomUUID(), enabled: true, host: '', port: '', isRegex: false }
}

/** 前端本地正则预校验（保存前再由后端统一校验）。 */
export function localRegexError(expression: string): string {
  try {
    new RegExp(expression)
    return ''
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export function isResponseItem(item: ProxyAutoHttpRuleItem): boolean {
  return item === 'responseHeader' || item === 'responseBody'
}

/** 解析粘贴的 URL 为 TLS 直通条目（取 host/port）。 */
export function tlsEntryFromUrl(raw: string): ProxyAutoTlsEntry | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  const host = url.hostname
  if (!host) return null
  const port = url.port || (url.protocol === 'https:' ? '443' : url.protocol === 'http:' ? '80' : '')
  return { id: crypto.randomUUID(), enabled: true, host, port, isRegex: false }
}
