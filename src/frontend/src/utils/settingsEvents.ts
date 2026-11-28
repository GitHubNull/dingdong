import type { ScopedKind } from '@/services/api'

/** 设置页保存/清除/导入五类分层配置后广播，已挂载的模块面板据此重载快照。 */
export const SCOPED_SETTINGS_CHANGED_EVENT = 'dingdong:scoped-settings-changed'

export function notifyScopedSettingsChanged(kind: ScopedKind): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SCOPED_SETTINGS_CHANGED_EVENT, { detail: kind }))
}