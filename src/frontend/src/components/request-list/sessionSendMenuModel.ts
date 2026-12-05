/**
 * 会话菜单条目模型：右键「会话管理」二级菜单与重放器替换弹窗共用。
 */

export interface SessionMenuEntry {
  id: string
  name: string
  group: string
  active: boolean
  enabled: boolean
}

export interface SessionMenuGroup {
  name: string
  items: SessionMenuEntry[]
}

/** 按分组聚合：无分组排最前，其余按组名码点序（不随系统 locale 漂移）。 */
export function groupSessions(sessions: SessionMenuEntry[]): SessionMenuGroup[] {
  const groups = new Map<string, SessionMenuEntry[]>()
  for (const item of sessions) {
    const key = item.group.trim()
    const list = groups.get(key)
    if (list) list.push(item)
    else groups.set(key, [item])
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => {
      if (a === b) return 0
      if (!a) return -1
      if (!b) return 1
      return a < b ? -1 : 1
    })
    .map(([name, items]) => ({ name, items }))
}
