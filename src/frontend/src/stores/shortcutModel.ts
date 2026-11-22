/**
 * 快捷键绑定模型：类型、持久化（localStorage）、默认值与冲突/孤儿判定纯函数。
 * 存储键为 dingdong_shortcuts（下划线风格，与 dingdong_settings 一致）。
 */

import { validateCombo } from '@/utils/shortcutCombo'

export interface ShortcutBinding {
  /** canonical 组合键；空串表示未绑定。 */
  combo: string
  /** 是否注册为系统全局热键。 */
  global: boolean
}

export type ShortcutBindingMap = Record<string, ShortcutBinding>

export interface ShortcutsPersisted {
  version: 1
  builtin: ShortcutBindingMap
  /** 插件动作绑定，键为 `${pluginId}::${actionId}`。 */
  plugin: ShortcutBindingMap
}

export const SHORTCUTS_STORAGE_KEY = 'dingdong_shortcuts'

/**
 * 底部工具栏（MenuToolbar mainMenus）的模块顺序；Ctrl+1..9 默认绑定与设置页行序都与它对齐。
 * `mock` 追加在末尾以保住既有 Ctrl+1..9 的保存值，默认绑定单独用 Ctrl+0。
 */
export const MODULE_TOOLBAR_ORDER = [
  'proxy',
  'traffic',
  'repeater',
  'intruder',
  'decoder',
  'target',
  'log',
  'plugins',
  'settings',
  'mock',
  // 新模块一律追加在末尾：前十个的 Ctrl+1..9/Ctrl+0 默认绑定保持不动。
  'hammer',
  'comparer',
] as const

export function makeBinding(combo = '', global = false): ShortcutBinding {
  return { combo, global }
}

function isPluginActionKey(key: string): boolean {
  return key.includes('::')
}

function validBinding(value: unknown): ShortcutBinding | null {
  if (typeof value !== 'object' || value === null) return null
  const candidate = value as Partial<ShortcutBinding>
  if (typeof candidate.combo !== 'string' || typeof candidate.global !== 'boolean') return null
  if (candidate.combo !== '' && validateCombo(candidate.combo) === null) return null
  return { combo: candidate.combo, global: candidate.global }
}

function sanitizeMap(raw: unknown, expectPluginKeys: boolean): ShortcutBindingMap {
  if (typeof raw !== 'object' || raw === null) return {}
  const result: ShortcutBindingMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isPluginActionKey(key) !== expectPluginKeys) continue
    const binding = validBinding(value)
    if (binding) result[key] = binding
  }
  return result
}

function defaultComboForIndex(index: number): string {
  return `Ctrl+${(index + 1) % 10}`
}

/** 内置动作默认绑定：前九个模块 Ctrl+1..9，第十个（Mock）Ctrl+0。
 *  后加模块（并发测试）默认不绑定，由用户在设置-快捷键页自设，避免挤占既有组合。 */
export function defaultBuiltinBindings(): ShortcutBindingMap {
  const bindings: ShortcutBindingMap = {}
  MODULE_TOOLBAR_ORDER.forEach((module, index) => {
    if (UNBOUND_MODULES.has(module)) {
      bindings[`module.${module}`] = makeBinding('', false)
      return
    }
    bindings[`module.${module}`] = makeBinding(defaultComboForIndex(index), false)
  })
  return bindings
}

const UNBOUND_MODULES: ReadonlySet<string> = new Set(['hammer', 'comparer'])

/**
 * 1.0 之前的旧默认布局（Ctrl+1..9 按 navigation.ts 数组序，与工具栏不一致）。
 * 加载时把「仍等于旧默认组合」的模块键就地重映射为新默认组合；用户改过键的组合
 * （不等于该模块的旧默认）原样保留，global 标记与非模块动作不受影响。
 */
const LEGACY_MODULE_COMBOS: Record<string, string> = {
  proxy: 'Ctrl+1',
  traffic: 'Ctrl+2',
  target: 'Ctrl+3',
  repeater: 'Ctrl+4',
  intruder: 'Ctrl+5',
  decoder: 'Ctrl+6',
  log: 'Ctrl+7',
  settings: 'Ctrl+8',
  plugins: 'Ctrl+9',
}

const DEFAULT_COMBOS_BY_MODULE: Record<string, string> = Object.fromEntries(
  MODULE_TOOLBAR_ORDER.map((module, index) => [module, defaultComboForIndex(index)]),
)

function remapLegacyModuleCombos(builtin: ShortcutBindingMap): ShortcutBindingMap {
  const remapped: ShortcutBindingMap = { ...builtin }
  for (const [module, legacyCombo] of Object.entries(LEGACY_MODULE_COMBOS)) {
    const binding = remapped[`module.${module}`]
    if (binding && binding.combo === legacyCombo) {
      remapped[`module.${module}`] = { ...binding, combo: DEFAULT_COMBOS_BY_MODULE[module] }
    }
  }
  return remapped
}

/** 读取持久化绑定；损坏数据逐条丢弃，内置缺省项回退默认值。 */
export function loadPersistedBindings(): ShortcutsPersisted {
  let raw: unknown = null
  try {
    raw = JSON.parse(localStorage.getItem(SHORTCUTS_STORAGE_KEY) ?? 'null')
  } catch {
    raw = null
  }
  if (typeof raw !== 'object' || raw === null) {
    return { version: 1, builtin: defaultBuiltinBindings(), plugin: {} }
  }
  const data = raw as Partial<ShortcutsPersisted>
  const builtin = remapLegacyModuleCombos({
    ...defaultBuiltinBindings(),
    ...sanitizeMap(data.builtin, false),
  })
  return {
    version: 1,
    builtin,
    plugin: sanitizeMap(data.plugin, true),
  }
}

/** 持久化绑定（失败静默，避免影响保存主流程）。 */
export function savePersistedBindings(data: ShortcutsPersisted): void {
  try {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(data))
  } catch {
    /* 忽略配额/隐私模式失败 */
  }
}

export function deepCopyBindings(data: ShortcutsPersisted): ShortcutsPersisted {
  return {
    version: 1,
    builtin: { ...data.builtin },
    plugin: { ...data.plugin },
  }
}

export interface ShortcutConflict {
  combo: string
  actionKeys: string[]
}

/**
 * 找出草稿中同 combo 绑定多个动作的冲突；返回冲突列表（按 combo 排序）。
 * combo 为空串（未绑定）与孤儿动作不参与冲突。
 */
export function findConflicts(
  builtin: ShortcutBindingMap,
  plugin: ShortcutBindingMap,
  knownActionKeys: Set<string>,
): ShortcutConflict[] {
  const byCombo = new Map<string, string[]>()
  const collect = (map: ShortcutBindingMap) => {
    for (const [key, binding] of Object.entries(map)) {
      if (!binding.combo || !knownActionKeys.has(key)) continue
      const keys = byCombo.get(binding.combo) ?? []
      keys.push(key)
      byCombo.set(binding.combo, keys)
    }
  }
  collect(builtin)
  collect(plugin)
  const conflicts: ShortcutConflict[] = []
  for (const [combo, keys] of byCombo) {
    if (keys.length > 1) conflicts.push({ combo, actionKeys: keys })
  }
  conflicts.sort((a, b) => a.combo.localeCompare(b.combo))
  return conflicts
}

/** combo → 已占用动作键（用于设置页显示某组合被谁占用）。 */
export function comboOwnerMap(
  builtin: ShortcutBindingMap,
  plugin: ShortcutBindingMap,
): Map<string, string[]> {
  const owners = new Map<string, string[]>()
  const collect = (map: ShortcutBindingMap) => {
    for (const [key, binding] of Object.entries(map)) {
      if (!binding.combo) continue
      const keys = owners.get(binding.combo) ?? []
      keys.push(key)
      owners.set(binding.combo, keys)
    }
  }
  collect(builtin)
  collect(plugin)
  return owners
}
