/**
 * 「设置 → 快捷键」页组合式逻辑：行/组模型拼装、保存与恢复默认、孤儿绑定清理。
 * 行数据全部派生自 shortcutsStore 草稿，页面不持有可变状态。
 */

import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import { pluginsStore } from '@/stores/plugins'
import { BUILTIN_ACTIONS } from '@/stores/shortcutActions'
import { shortcutsStore } from '@/stores/shortcuts'

export interface ShortcutRow {
  /** 稳定动作键：内置 id 或 `${pluginId}::${actionId}`。 */
  key: string
  title: string
  description: string
  combo: string
  global: boolean
}

export interface ShortcutGroup {
  key: string
  title: string
  rows: ShortcutRow[]
}

const PLUGIN_KEY_SEPARATOR = '::'

export function useShortcutSettings() {
  const { t } = useI18n()

  onMounted(() => {
    shortcutsStore.loadDraft()
    if (pluginsStore.plugins.value.length === 0) void pluginsStore.load()
  })

  function draftSection(key: string): Record<string, { combo: string; global: boolean }> {
    return key.includes(PLUGIN_KEY_SEPARATOR)
      ? shortcutsStore.draft.value.plugin
      : shortcutsStore.draft.value.builtin
  }

  function toRow(key: string, title: string, description: string): ShortcutRow {
    const binding = draftSection(key)[key] ?? { combo: '', global: false }
    return { key, title, description, combo: binding.combo, global: binding.global }
  }

  const builtinGroups = computed<ShortcutGroup[]>(() => [
    {
      key: 'modules',
      title: t('settings.shortcuts.groups.modules'),
      rows: BUILTIN_ACTIONS.filter((action) => action.category === 'modules').map((action) =>
        toRow(action.id, t(action.labelKey), ''),
      ),
    },
    {
      key: 'toggles',
      title: t('settings.shortcuts.groups.toggles'),
      rows: BUILTIN_ACTIONS.filter((action) => action.category === 'toggles').map((action) =>
        toRow(action.id, t(action.labelKey), ''),
      ),
    },
  ])

  const pluginGroups = computed<ShortcutGroup[]>(() =>
    pluginsStore.plugins.value
      .filter((plugin) => (plugin.actions ?? []).length > 0)
      .map((plugin) => ({
        key: `plugin:${plugin.id}`,
        title: plugin.name,
        rows: (plugin.actions ?? []).map((action) =>
          toRow(`${plugin.id}${PLUGIN_KEY_SEPARATOR}${action.id}`, action.title, action.description),
        ),
      })),
  )

  const pluginsWithoutActions = computed(() =>
    pluginsStore.plugins.value.filter((plugin) => (plugin.actions ?? []).length === 0),
  )

  const noPluginActionsHint = computed(() =>
    pluginsWithoutActions.value.length === 0
      ? ''
      : t('settings.shortcuts.noPluginActions', {
          names: pluginsWithoutActions.value.map((plugin) => plugin.name).join(', '),
        }),
  )

  const orphanRows = computed<ShortcutRow[]>(() =>
    shortcutsStore.orphanPluginKeys.value.map((key) => toRow(key, key, '')),
  )

  const conflicts = computed(() => shortcutsStore.draftConflicts.value)

  function conflictNames(key: string): string {
    const conflict = shortcutsStore.draftConflictFor(key)
    if (!conflict) return ''
    const names = conflict.actionKeys
      .filter((actionKey) => actionKey !== key)
      .map((actionKey) => titleOf(actionKey))
    return t('settings.shortcuts.conflict', { names: names.join(', ') })
  }

  function titleOf(actionKey: string): string {
    for (const group of [...builtinGroups.value, ...pluginGroups.value]) {
      const row = group.rows.find((candidate) => candidate.key === actionKey)
      if (row) return row.title
    }
    return actionKey
  }

  function globalErrorOf(key: string): string {
    const message = shortcutsStore.globalErrorFor(key)
    return message ? t('settings.shortcuts.globalFailed', { message }) : ''
  }

  function setCombo(key: string, combo: string): void {
    shortcutsStore.setDraftBinding(key, combo)
  }

  function setGlobal(key: string, global: boolean): void {
    shortcutsStore.setDraftGlobal(key, global)
  }

  function cleanOrphans(): void {
    shortcutsStore.removePluginBindings(shortcutsStore.orphanPluginKeys.value)
  }

  function resetAll(): void {
    shortcutsStore.resetDraftDefaults()
    toast.info(t('settings.shortcuts.resetDone'))
  }

  async function save(): Promise<void> {
    const ok = await shortcutsStore.saveDraft()
    if (ok) {
      toast.success(t('settings.shortcuts.saveOk'))
    } else {
      toast.error(t('settings.shortcuts.conflictBlocked'))
    }
  }

  return {
    dirty: computed(() => shortcutsStore.dirty.value),
    globalSupported: computed(() => shortcutsStore.globalSupported.value),
    builtinGroups,
    pluginGroups,
    noPluginActionsHint,
    orphanRows,
    conflicts,
    conflictNames,
    globalErrorOf,
    setCombo,
    setGlobal,
    cleanOrphans,
    resetAll,
    save,
  }
}
