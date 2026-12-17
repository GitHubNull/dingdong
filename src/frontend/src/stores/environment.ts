/**
 * 环境变量状态：分层配置草稿（用户级 / 项目级）、保存与清除、YAML 导入导出与脚本试算封装。
 * 双作用域逻辑对齐 useScopedSettings：该层缺失时回退有效值作为草稿基线。
 */

import { computed, ref } from 'vue'

import type { ScopedSettingsDto, SettingsScope } from '@/services/api'
import { apiService } from '@/services/api'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import {
  defaultEnvironmentConfig,
  environmentEffectiveVariables,
  normalizeEnvironmentConfig,
  type EnvironmentConfig,
  type EnvironmentImportOutcome,
  type EnvironmentScriptTestResult,
  type EnvVariable
} from '@/services/api/environmentTypes'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'

const scope = ref<SettingsScope>('user')
const dto = ref<ScopedSettingsDto | null>(null)
const config = ref<EnvironmentConfig>(defaultEnvironmentConfig())
const savedSnapshot = ref(JSON.stringify(config.value))
const loading = ref(false)
const saving = ref(false)
const clearing = ref(false)
const loaded = ref(false)

const dirty = computed(() => JSON.stringify(config.value) !== savedSnapshot.value)
const projectOverride = computed(() => !!dto.value?.project)
const activeEnvironment = computed(
  () =>
    config.value.environments.find((env) => env.id === config.value.activeEnvironmentId) ??
    config.value.environments[0] ??
    null
)
const currentVariables = computed(() => environmentEffectiveVariables(config.value))

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function adopt(next: ScopedSettingsDto): void {
  dto.value = next
  const level = scope.value === 'user' ? next.user : next.project
  const draft = normalizeEnvironmentConfig(level ?? next.effective)
  config.value = draft
  savedSnapshot.value = JSON.stringify(draft)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    adopt(await apiService.getScopedSettings('environment'))
    loaded.value = true
    const warnings = dto.value?.warnings ?? []
    if (warnings.length) toast.warning(warnings.join('；'))
  } catch (error) {
    toast.error(i18n.global.t('environment.store.loadFailed', { message: messageOf(error) }))
  } finally {
    loading.value = false
  }
}

async function setScope(next: SettingsScope): Promise<void> {
  if (scope.value === next) return
  scope.value = next
  await load()
}

/** 首次使用时懒加载；已加载或加载中不重复请求。 */
async function ensureLoaded(): Promise<void> {
  if (loaded.value || loading.value) return
  await load()
}

async function save(): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  try {
    const payload = JSON.parse(JSON.stringify(config.value)) as EnvironmentConfig
    adopt(await apiService.saveScopedSettings('environment', scope.value, payload))
    notifyScopedSettingsChanged('environment')
    toast.success(i18n.global.t('environment.store.saved'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('environment.store.saveFailed', { message: messageOf(error) }))
    return false
  } finally {
    saving.value = false
  }
}

async function clearProject(): Promise<boolean> {
  if (clearing.value) return false
  clearing.value = true
  try {
    adopt(await apiService.clearScopedProject('environment'))
    notifyScopedSettingsChanged('environment')
    toast.success(i18n.global.t('environment.store.projectCleared'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('environment.store.clearFailed', { message: messageOf(error) }))
    return false
  } finally {
    clearing.value = false
  }
}

function exportYaml(): Promise<string> {
  return apiService.environmentExportYaml()
}

async function importYaml(
  yaml: string,
  target: SettingsScope,
  targetEnvironmentId?: string | null
): Promise<EnvironmentImportOutcome> {
  const outcome = await apiService.environmentImportYaml(yaml, target, targetEnvironmentId)
  adopt(outcome.config)
  notifyScopedSettingsChanged('environment')
  return outcome
}

function testScript(source: string, variable: EnvVariable): Promise<EnvironmentScriptTestResult> {
  return apiService.environmentTestScript(source, variable)
}

export const environmentStore = {
  scope,
  dto,
  config,
  loading,
  saving,
  clearing,
  loaded,
  dirty,
  projectOverride,
  activeEnvironment,
  currentVariables,
  load,
  ensureLoaded,
  setScope,
  save,
  clearProject,
  exportYaml,
  importYaml,
  testScript
}
