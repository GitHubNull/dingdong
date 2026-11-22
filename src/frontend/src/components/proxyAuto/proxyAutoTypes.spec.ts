// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest'
import {
  defaultProxyAutoHttpRules,
  normalizeProxyAutoConfig,
  type ProxyAutoHttpRule,
  type ProxyAutoTlsEntry,
  type ProxyAutoWsRule
} from '@/services/api/proxyAutoTypes'
import { newHttpRule, newTlsEntry, newWsRule, tlsEntryFromUrl } from './proxyAutoFormats'

const httpRule = (id: string, matchExpression: string): ProxyAutoHttpRule => ({
  ...newHttpRule(),
  id,
  matchExpression,
  matchType: 'regex'
})

const wsRule = (id: string): ProxyAutoWsRule => ({ ...newWsRule(), id })

const tlsEntry = (id: string, host = ''): ProxyAutoTlsEntry => ({ ...newTlsEntry(), id, host })

const uniqueIds = (ids: string[]): number => new Set(ids).size

describe('proxyAuto 规则 id', () => {
  it('预置 HTTP 规则 id 非空且两两唯一', () => {
    const rules = defaultProxyAutoHttpRules()
    expect(rules).toHaveLength(5)
    expect(rules.every(rule => rule.id.length > 0)).toBe(true)
    expect(uniqueIds(rules.map(rule => rule.id))).toBe(rules.length)
  })

  it('normalize 对空 id / 重复 id 兜底为唯一 id', () => {
    const raw = {
      httpRules: [httpRule('', 'a'), httpRule('', 'b'), httpRule('dup', 'c'), httpRule('dup', 'd')],
      wsRules: [wsRule('')],
      tlsPassthrough: [tlsEntry(''), tlsEntry('keep', 'example.com')]
    }
    const config = normalizeProxyAutoConfig(raw)
    const httpIds = config.httpRules.map(rule => rule.id)
    expect(httpIds.every(id => id.length > 0)).toBe(true)
    expect(uniqueIds(httpIds)).toBe(httpIds.length)
    expect(config.httpRules.map(rule => rule.matchExpression)).toEqual(['a', 'b', 'c', 'd'])
    expect(config.wsRules.every(rule => rule.id.length > 0)).toBe(true)
    const tlsIds = config.tlsPassthrough.map(entry => entry.id)
    expect(uniqueIds(tlsIds)).toBe(tlsIds.length)
    expect(config.tlsPassthrough[1]!.id).toBe('keep')
  })

  it('normalize 保留已有唯一 id 且不回退其余字段', () => {
    const config = normalizeProxyAutoConfig({
      httpRules: [{ ...httpRule('rule-1', 'x'), name: 'X', enabled: true }]
    })
    expect(config.httpRules[0]!.id).toBe('rule-1')
    expect(config.httpRules[0]!.name).toBe('X')
    expect(config.httpRules[0]!.enabled).toBe(true)
    expect(config.httpRules[0]!.matchType).toBe('regex')
  })

  it('工厂函数生成非空唯一 id', () => {
    const items = [newHttpRule(), newHttpRule(), newWsRule(), newWsRule(), newTlsEntry(), newTlsEntry()]
    expect(items.every(item => item.id.length > 0)).toBe(true)
    expect(uniqueIds(items.map(item => item.id))).toBe(items.length)
  })

  it('tlsEntryFromUrl 生成唯一 id 且解析不回退', () => {
    const a = tlsEntryFromUrl('https://example.com:8443/path')
    const b = tlsEntryFromUrl('http://internal.local')
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(a!.id).not.toBe(b!.id)
    expect(a!.host).toBe('example.com')
    expect(a!.port).toBe('8443')
    expect(b!.host).toBe('internal.local')
    expect(b!.port).toBe('80')
    expect(tlsEntryFromUrl('not a url')).toBeNull()
  })
})
