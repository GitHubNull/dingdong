import { describe, expect, it } from 'vitest'

import {
  collectGroups,
  DEFAULT_SESSION_SEARCH,
  filterSessions,
  isValidRegex
} from './sessionSearch'
import type { UserSession } from '@/services/api/sessionTypes'

function session(partial: Partial<UserSession>): UserSession {
  return {
    id: partial.id ?? 's1',
    name: partial.name ?? 'session',
    description: partial.description ?? '',
    group: partial.group ?? '',
    enabled: partial.enabled ?? true,
    active: partial.active ?? false,
    fields: partial.fields ?? []
  }
}

const sessions = [
  session({
    id: 'a',
    name: 'Admin',
    group: '管理员',
    description: '后台账号',
    active: true,
    fields: [{ name: 'token', value: 'admin-token', location: 'header', path: 'Authorization' }]
  }),
  session({ id: 'b', name: 'guest', group: '访客', enabled: false }),
  session({ id: 'c', name: 'user', group: '管理员', description: '普通用户' })
]

describe('filterSessions', () => {
  it('returns all sessions for empty query', () => {
    expect(filterSessions(sessions, DEFAULT_SESSION_SEARCH)).toHaveLength(3)
  })

  it('matches name, group, description and field values case-insensitively', () => {
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: 'admin' }).map((s) => s.id)).toEqual(['a'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: '管理员' }).map((s) => s.id)).toEqual(['a', 'c'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: '后台' }).map((s) => s.id)).toEqual(['a'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: 'admin-token' }).map((s) => s.id)).toEqual(['a'])
  })

  it('supports regex mode and falls back to pass-through on invalid pattern', () => {
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: '^adm', regex: true }).map((s) => s.id)).toEqual(['a'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, keyword: '(', regex: true })).toHaveLength(3)
  })

  it('filters by group and status', () => {
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, group: '管理员' }).map((s) => s.id)).toEqual(['a', 'c'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, status: 'enabled' }).map((s) => s.id)).toEqual(['a', 'c'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, status: 'disabled' }).map((s) => s.id)).toEqual(['b'])
    expect(filterSessions(sessions, { ...DEFAULT_SESSION_SEARCH, status: 'active' }).map((s) => s.id)).toEqual(['a'])
  })
})

describe('collectGroups', () => {
  it('dedupes, trims and sorts groups', () => {
    expect(collectGroups(sessions)).toEqual(['管理员', '访客'])
    expect(collectGroups([session({ group: ' ' })])).toEqual([])
  })
})

describe('isValidRegex', () => {
  it('validates patterns', () => {
    expect(isValidRegex('abc')).toBe(true)
    expect(isValidRegex('')).toBe(true)
    expect(isValidRegex('(')).toBe(false)
  })
})
