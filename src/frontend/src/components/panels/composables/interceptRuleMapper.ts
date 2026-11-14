export interface InterceptRule {
  id: string
  pattern: string
  method: string
  contentType: string
  matchType: 'wildcard' | 'regex' | 'exact'
  enabled: boolean
  lastMatch?: Date
  /** WS 帧规则：帧类型（text/binary，空=任意） */
  frameType?: string
  /** WS 帧规则：方向（c2s/s2c，空=任意） */
  direction?: string
}

export type BackendInterceptRule = {
  id?: string
  pattern?: string
  method?: string | null
  hostname?: string | null
  content_type?: string | null
  frame_type?: string | null
  direction?: string | null
  enabled?: boolean
}

export function fromBackendRule(raw: BackendInterceptRule): InterceptRule {
  return {
    id: raw.id ?? '',
    pattern: raw.pattern ?? '',
    method: raw.method ?? '',
    contentType: raw.content_type ?? '',
    matchType: 'wildcard',
    enabled: raw.enabled ?? true,
    frameType: raw.frame_type ?? '',
    direction: raw.direction ?? ''
  }
}

export function toBackendRule(rule: InterceptRule): BackendInterceptRule {
  return {
    id: rule.id,
    pattern: rule.pattern,
    method: rule.method || null,
    hostname: null,
    content_type: rule.contentType || null,
    frame_type: rule.frameType || null,
    direction: rule.direction || null,
    enabled: rule.enabled
  }
}
