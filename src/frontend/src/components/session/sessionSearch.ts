/**
 * 会话列表搜索：简单（子串）+ 高级（正则、分组、启用状态）过滤纯逻辑。
 * 关键词命中范围：名称 / 分组 / 描述 / 字段名 / 字段值 / 表达式。
 */

import type { UserSession } from '@/services/api/sessionTypes'

export type SessionStatusFilter = 'all' | 'enabled' | 'disabled' | 'active'

export interface SessionSearchQuery {
  keyword: string
  /** 空串表示全部分组。 */
  group: string
  status: SessionStatusFilter
  regex: boolean
}

export const DEFAULT_SESSION_SEARCH: SessionSearchQuery = {
  keyword: '',
  group: '',
  status: 'all',
  regex: false
}

function matchesKeyword(session: UserSession, query: SessionSearchQuery): boolean {
  const keyword = query.keyword.trim()
  if (!keyword) return true
  const haystacks = [
    session.name,
    session.group,
    session.description,
    ...session.fields.flatMap((field) => [field.name, field.value, field.path])
  ]
  if (query.regex) {
    let pattern: RegExp
    try {
      pattern = new RegExp(keyword, 'i')
    } catch {
      return true
    }
    return haystacks.some((text) => pattern.test(text))
  }
  const lower = keyword.toLowerCase()
  return haystacks.some((text) => text.toLowerCase().includes(lower))
}

function matchesStatus(session: UserSession, status: SessionStatusFilter): boolean {
  if (status === 'enabled') return session.enabled
  if (status === 'disabled') return !session.enabled
  if (status === 'active') return session.active
  return true
}

export function filterSessions(
  sessions: UserSession[],
  query: SessionSearchQuery
): UserSession[] {
  return sessions.filter(
    (session) =>
      matchesKeyword(session, query) &&
      (query.group === '' || session.group === query.group) &&
      matchesStatus(session, query.status)
  )
}

/** 现有分组去重排序（供分组下拉）。 */
export function collectGroups(sessions: UserSession[]): string[] {
  const groups = new Set<string>()
  for (const session of sessions) {
    const group = session.group.trim()
    if (group) groups.add(group)
  }
  // 码点序：不随运行环境 locale 漂移（localeCompare 在中文系统按拼音排序）
  return Array.from(groups).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 关键词是否构成合法正则（高亮非法输入）。 */
export function isValidRegex(keyword: string): boolean {
  if (!keyword.trim()) return true
  try {
    new RegExp(keyword)
    return true
  } catch {
    return false
  }
}
