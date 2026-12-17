/**
 * 内置快捷键动作目录与执行器。
 * 动作 id 稳定不变（持久化绑定以 id 为键），文案经 i18n 键解析。
 */

import { ipcApiService } from '@/services/api/ipcApiService'
import { navigationStore } from './navigation'
import { MODULE_TOOLBAR_ORDER } from './shortcutModel'
import { proxyStore } from './proxy'

export type ShortcutCategory = 'modules' | 'toggles'

export interface ShortcutActionDef {
  id: string
  /** i18n 键（settings.shortcuts.actions.*）。 */
  labelKey: string
  category: ShortcutCategory
}

const MODULE_LABEL_KEYS: Record<(typeof MODULE_TOOLBAR_ORDER)[number], string> = {
  proxy: 'moduleProxy',
  traffic: 'moduleTraffic',
  target: 'moduleTarget',
  repeater: 'moduleRepeater',
  intruder: 'moduleIntruder',
  hammer: 'moduleHammer',
  decoder: 'moduleDecoder',
  comparer: 'moduleComparer',
  log: 'moduleLog',
  settings: 'moduleSettings',
  plugins: 'modulePlugins',
  mock: 'moduleMock',
  session: 'moduleSession',
  authz: 'moduleAuthz',
  environment: 'moduleEnvironment',
}

export const BUILTIN_ACTIONS: ShortcutActionDef[] = [
  ...MODULE_TOOLBAR_ORDER.map((moduleId) => ({
    id: `module.${moduleId}`,
    labelKey: `settings.shortcuts.actions.${MODULE_LABEL_KEYS[moduleId]}`,
    category: 'modules' as const,
  })),
  { id: 'proxy.toggleProxy', labelKey: 'settings.shortcuts.actions.toggleProxy', category: 'toggles' },
  {
    id: 'intercept.toggleIntercept',
    labelKey: 'settings.shortcuts.actions.toggleIntercept',
    category: 'toggles',
  },
]

const BUILTIN_ACTION_IDS = new Set(BUILTIN_ACTIONS.map((action) => action.id))

export function isBuiltinActionKey(key: string): boolean {
  return BUILTIN_ACTION_IDS.has(key)
}

/** 执行内置动作；未知 id 静默忽略（版本升级后遗留绑定的兜底）。 */
export function executeBuiltinAction(id: string): void {
  if (id.startsWith('module.')) {
    navigationStore.openModule(id.slice('module.'.length))
    return
  }
  if (id === 'proxy.toggleProxy') {
    void proxyStore.toggle().catch(() => undefined)
    return
  }
  if (id === 'intercept.toggleIntercept') {
    void toggleIntercept()
  }
}

async function toggleIntercept(): Promise<void> {
  const status = await ipcApiService.getInterceptStatus()
  await ipcApiService.toggleIntercept(!status.enabled)
}
