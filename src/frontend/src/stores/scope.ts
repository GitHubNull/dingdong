import { i18n } from '@/i18n'
import { computed, ref } from 'vue'
import { apiService } from '@/services/api'
import type { ScopeConfig, ScopeRule } from '@/services/api'
import {
  cloneScopeConfig,
  cloneScopeRule,
  createEmptyScopeConfig,
  createScopeRuleId,
  parsePastedUrls,
  type ScopeRuleKind
} from '@/components/target/scopeRules'

const saved = ref<ScopeConfig>(createEmptyScopeConfig())
const draft = ref<ScopeConfig>(createEmptyScopeConfig())
const revision = ref(0)
const initialized = ref(false)
const loading = ref(false)
const saving = ref(false)
const loadingFile = ref(false)
const pasting = ref(false)
const lastError = ref<string | null>(null)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isolatedCopy(config: ScopeConfig): ScopeConfig {
  const copy = cloneScopeConfig(config)
  for (const rule of [...copy.includes, ...copy.excludes]) {
    if (!rule.id) rule.id = createScopeRuleId()
  }
  return copy
}

function replaceDraft(config: ScopeConfig): void {
  draft.value = isolatedCopy(config)
  revision.value += 1
}

async function load(): Promise<boolean> {
  if (initialized.value || loading.value) return initialized.value
  loading.value = true
  lastError.value = null
  try {
    const config = isolatedCopy(await apiService.getScope())
    saved.value = config
    draft.value = isolatedCopy(config)
    initialized.value = true
    revision.value += 1
    return true
  } catch (error) {
    lastError.value = i18n.global.t('target.scopeErr.loadFail', { msg: messageOf(error) })
    return false
  } finally {
    loading.value = false
  }
}

function setDraft(config: ScopeConfig): void {
  replaceDraft(config)
}

/** 设置页保存/清除项目覆盖后强制重读后端有效配置。 */
async function reload(): Promise<boolean> {
  initialized.value = false
  return load()
}

async function save(): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  lastError.value = null
  try {
    const result = isolatedCopy(await apiService.saveScope(cloneScopeConfig(draft.value)))
    saved.value = result
    draft.value = isolatedCopy(result)
    revision.value += 1
    return true
  } catch (error) {
    lastError.value = i18n.global.t('target.scopeErr.saveFail', { msg: messageOf(error) })
    return false
  } finally {
    saving.value = false
  }
}

async function loadFile(path: string): Promise<boolean> {
  if (!path || loadingFile.value) return false
  loadingFile.value = true
  lastError.value = null
  try {
    replaceDraft(await apiService.loadScopeFile(path))
    return true
  } catch (error) {
    lastError.value = i18n.global.t('target.scopeErr.loadFileFail', { msg: messageOf(error) })
    return false
  } finally {
    loadingFile.value = false
  }
}

async function paste(): Promise<number> {
  if (pasting.value) return 0
  pasting.value = true
  lastError.value = null
  try {
    const text = await apiService.readClipboardText()
    const result = parsePastedUrls(text)
    if (result.errors.length) {
      lastError.value = result.errors.join('；')
      return 0
    }
    if (!result.rules.length) {
      lastError.value = i18n.global.t('target.scopeErr.clipboardEmpty')
      return 0
    }
    draft.value = {
      ...cloneScopeConfig(draft.value),
      includes: [...draft.value.includes.map(cloneScopeRule), ...result.rules]
    }
    revision.value += 1
    return result.rules.length
  } catch (error) {
    lastError.value = i18n.global.t('target.scopeErr.clipboardReadFail', { msg: messageOf(error) })
    return 0
  } finally {
    pasting.value = false
  }
}

function cancel(): void {
  replaceDraft(saved.value)
  lastError.value = null
}

function upsertRule(kind: ScopeRuleKind, rule: ScopeRule): void {
  const rules = draft.value[kind].map(cloneScopeRule)
  const index = rules.findIndex((item: ScopeRule) => item.id === rule.id)
  if (index >= 0) rules[index] = cloneScopeRule(rule)
  else rules.push(cloneScopeRule(rule))
  draft.value = { ...cloneScopeConfig(draft.value), [kind]: rules }
  revision.value += 1
}

function removeRule(kind: ScopeRuleKind, id: string): void {
  draft.value = {
    ...cloneScopeConfig(draft.value),
    [kind]: draft.value[kind].filter((rule: ScopeRule) => rule.id !== id).map(cloneScopeRule)
  }
  revision.value += 1
}

function setAdvancedControl(enabled: boolean): void {
  draft.value = { ...cloneScopeConfig(draft.value), advancedControl: enabled }
  revision.value += 1
}

export const scopeStore = {
  saved,
  draft,
  revision,
  initialized,
  loading,
  saving,
  loadingFile,
  pasting,
  lastError,
  busy: computed(() => loading.value || saving.value || loadingFile.value || pasting.value),
  dirty: computed(() => JSON.stringify(saved.value) !== JSON.stringify(draft.value)),
  load,
  save,
  loadFile,
  paste,
  cancel,
  setDraft,
  reload,
  upsertRule,
  removeRule,
  setAdvancedControl
}
