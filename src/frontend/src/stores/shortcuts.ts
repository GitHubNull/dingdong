/**
 * 快捷键系统 store（模块级单例）：
 * - 绑定表（已保存 bindings + 设置页草稿 draft）与冲突/孤儿判定；
 * - 应用内 keydown 分发器（document capture 阶段，仅拦截已注册组合）；
 * - 系统全局热键同步（官方 global-shortcut 插件，逐条注册、失败逐条记录）。
 * 持久化经设置通信层落后端 config/shortcuts.yaml（get_shortcuts / save_shortcuts）。
 */

import { computed, ref } from 'vue'

import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import { ipcApiService } from '@/services/api/ipcApiService'
import {
  isGlobalShortcutSupported,
  registerGlobalShortcut,
  unregisterGlobalShortcut,
} from '@/services/api/shortcutTauriApi'
import {
  comboHasStrongModifier,
  eventToCombo,
  isEditableTarget,
} from '@/utils/shortcutCombo'
import { pluginsStore } from './plugins'
import {
  comboOwnerMap,
  deepCopyBindings,
  defaultBuiltinBindings,
  findConflicts,
  makeBinding,
  normalizeShortcutsData,
  type ShortcutBindingMap,
  type ShortcutsPersisted,
  type ShortcutConflict,
} from './shortcutModel'
import { BUILTIN_ACTIONS, executeBuiltinAction, isBuiltinActionKey } from './shortcutActions'

const PLUGIN_KEY_SEPARATOR = '::'

export interface PluginActionEntry {
  key: string
  pluginId: string
  actionId: string
  pluginName: string
  title: string
  description: string
}

function pluginActionKey(pluginId: string, actionId: string): string {
  return `${pluginId}${PLUGIN_KEY_SEPARATOR}${actionId}`
}

export function parsePluginActionKey(
  key: string,
): { pluginId: string; actionId: string } | null {
  const index = key.indexOf(PLUGIN_KEY_SEPARATOR)
  if (index <= 0 || index + PLUGIN_KEY_SEPARATOR.length >= key.length) return null
  return {
    pluginId: key.slice(0, index),
    actionId: key.slice(index + PLUGIN_KEY_SEPARATOR.length),
  }
}

const emptyPersisted = (): ShortcutsPersisted => ({ version: 1, builtin: {}, plugin: {} })

const bindings = ref<ShortcutsPersisted>(emptyPersisted())
const draft = ref<ShortcutsPersisted>(emptyPersisted())
const recordingActive = ref(false)
const globalSupported = ref(isGlobalShortcutSupported())
/** 全局热键注册失败记录：actionKey → 错误信息。 */
const globalErrors = ref<Record<string, string>>({})

let initialized = false
let installed = false
/** 已成功注册的全局组合：combo → actionKey（非响应式内部簿记）。 */
const registeredCombos = new Map<string, string>()

const pluginActions = computed<PluginActionEntry[]>(() =>
  pluginsStore.plugins.value.flatMap((plugin) =>
    (plugin.actions ?? []).map((action) => ({
      key: pluginActionKey(plugin.id, action.id),
      pluginId: plugin.id,
      actionId: action.id,
      pluginName: plugin.name,
      title: action.title,
      description: action.description,
    })),
  ),
)

const knownActionKeys = computed<Set<string>>(() => {
  const keys = new Set(BUILTIN_ACTIONS.map((action) => action.id))
  for (const entry of pluginActions.value) keys.add(entry.key)
  return keys
})

/** 已保存绑定派生的 combo → actionKey 分发表（孤儿插件动作跳过）。 */
const comboMap = computed<Map<string, string>>(() => {
  const map = new Map<string, string>()
  const known = knownActionKeys.value
  const collect = (section: ShortcutBindingMap) => {
    for (const [key, binding] of Object.entries(section)) {
      if (!binding.combo || !known.has(key)) continue
      map.set(binding.combo, key)
    }
  }
  collect(bindings.value.builtin)
  collect(bindings.value.plugin)
  return map
})

const draftConflicts = computed<ShortcutConflict[]>(() =>
  findConflicts(draft.value.builtin, draft.value.plugin, knownActionKeys.value),
)

const orphanPluginKeys = computed<string[]>(() => {
  const known = knownActionKeys.value
  return Object.keys(draft.value.plugin).filter((key) => !known.has(key))
})

const dirty = computed(
  () => JSON.stringify(draft.value) !== JSON.stringify(bindings.value),
)

async function dispatchAction(actionKey: string): Promise<void> {
  if (isBuiltinActionKey(actionKey)) {
    executeBuiltinAction(actionKey)
    return
  }
  const parsed = parsePluginActionKey(actionKey)
  if (!parsed) return
  try {
    await ipcApiService.callPluginAction(parsed.pluginId, parsed.actionId, null)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(i18n.global.t('settings.shortcuts.pluginTriggerFailed', { message }))
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (recordingActive.value) return
  const combo = eventToCombo(event)
  if (!combo) return
  const actionKey = comboMap.value.get(combo)
  if (!actionKey) return
  if (isEditableTarget(event.target) && !comboHasStrongModifier(combo)) return
  event.preventDefault()
  event.stopPropagation()
  void dispatchAction(actionKey)
}

async function loadBindings(): Promise<ShortcutsPersisted> {
  try {
    return normalizeShortcutsData(await ipcApiService.getShortcuts())
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn('Failed to load shortcuts, using defaults:', message)
    return normalizeShortcutsData(null)
  }
}

/** 加载后端绑定并同步全局热键；插件清单异步补齐后重同步一次。 */
async function init(): Promise<void> {
  if (initialized) return
  initialized = true
  bindings.value = await loadBindings()
  draft.value = deepCopyBindings(bindings.value)
  void syncGlobal()
  try {
    await pluginsStore.load()
    await syncGlobal()
  } catch {
    /* 插件清单不可用时插件绑定按孤儿处理 */
  }
}

function installDispatcher(): void {
  if (!initialized) void init()
  if (installed) return
  installed = true
  document.addEventListener('keydown', handleKeydown, true)
}

function uninstallDispatcher(): void {
  if (!installed) return
  installed = false
  document.removeEventListener('keydown', handleKeydown, true)
}

function sectionFor(actionKey: string): ShortcutBindingMap {
  return parsePluginActionKey(actionKey) ? draft.value.plugin : draft.value.builtin
}

function setDraftBinding(actionKey: string, combo: string): void {
  const section = sectionFor(actionKey)
  const current = section[actionKey] ?? makeBinding('', false)
  section[actionKey] = { combo, global: current.global }
}

function setDraftGlobal(actionKey: string, global: boolean): void {
  const section = sectionFor(actionKey)
  const current = section[actionKey] ?? makeBinding('', false)
  section[actionKey] = { combo: current.combo, global }
}

function clearDraftBinding(actionKey: string): void {
  setDraftBinding(actionKey, '')
}

function removePluginBindings(keys: string[]): void {
  for (const key of keys) delete draft.value.plugin[key]
}

function resetDraftDefaults(): void {
  draft.value = { version: 1, builtin: defaultBuiltinBindings(), plugin: {} }
}

function loadDraft(): void {
  draft.value = deepCopyBindings(bindings.value)
}

/** 保存草稿到后端；存在冲突时返回 false 且不落盘。 */
async function saveDraft(): Promise<boolean> {
  if (draftConflicts.value.length > 0) return false
  const saved = await ipcApiService.saveShortcuts(deepCopyBindings(draft.value))
  bindings.value = normalizeShortcutsData(saved)
  await syncGlobal()
  return true
}

/** 设置导入后强制重读后端绑定并重同步全局热键（覆盖未保存草稿）。 */
async function reloadFromBackend(): Promise<void> {
  bindings.value = await loadBindings()
  draft.value = deepCopyBindings(bindings.value)
  await syncGlobal()
}

/** 全局热键同步串行化：init 的两次调用与页内保存可能并发，排队执行避免重复注册竞态。 */
let syncInFlight: Promise<void> = Promise.resolve()

function syncGlobal(): Promise<void> {
  syncInFlight = syncInFlight
    .then(() => syncGlobalNow())
    .catch(() => undefined)
  return syncInFlight
}

async function syncGlobalNow(): Promise<void> {
  const desired = new Map<string, string>()
  const known = knownActionKeys.value
  const collect = (section: ShortcutBindingMap) => {
    for (const [key, binding] of Object.entries(section)) {
      if (!binding.global || !binding.combo || !known.has(key)) continue
      desired.set(binding.combo, key)
    }
  }
  collect(bindings.value.builtin)
  collect(bindings.value.plugin)

  for (const [combo, actionKey] of Array.from(registeredCombos)) {
    if (desired.get(combo) === actionKey) continue
    registeredCombos.delete(combo)
    try {
      await unregisterGlobalShortcut(combo)
    } catch {
      /* 注销失败不阻塞其余条目 */
    }
  }
  const errors: Record<string, string> = {}
  for (const [combo, actionKey] of desired) {
    if (registeredCombos.has(combo)) continue
    try {
      const registered = await registerGlobalShortcut(combo, () => {
        void dispatchAction(actionKey)
      })
      if (registered) registeredCombos.set(combo, actionKey)
    } catch (error) {
      errors[actionKey] = error instanceof Error ? error.message : String(error)
    }
  }
  globalErrors.value = errors
}

function draftConflictFor(actionKey: string): ShortcutConflict | null {
  return draftConflicts.value.find((conflict) => conflict.actionKeys.includes(actionKey)) ?? null
}

function draftComboOwners(): Map<string, string[]> {
  return comboOwnerMap(draft.value.builtin, draft.value.plugin)
}

function globalErrorFor(actionKey: string): string {
  return globalErrors.value[actionKey] ?? ''
}

/** 仅测试用：重置模块级单例状态，保证用例隔离。 */
function resetForTest(): void {
  initialized = false
  installed = false
  registeredCombos.clear()
  bindings.value = emptyPersisted()
  draft.value = emptyPersisted()
  recordingActive.value = false
  globalErrors.value = {}
}

export const shortcutsStore = {
  bindings,
  draft,
  recordingActive,
  globalSupported,
  globalErrors,
  pluginActions,
  knownActionKeys,
  draftConflicts,
  orphanPluginKeys,
  dirty,
  init,
  installDispatcher,
  uninstallDispatcher,
  loadDraft,
  saveDraft,
  reloadFromBackend,
  resetDraftDefaults,
  setDraftBinding,
  setDraftGlobal,
  clearDraftBinding,
  removePluginBindings,
  draftConflictFor,
  draftComboOwners,
  globalErrorFor,
  resetForTest,
}
