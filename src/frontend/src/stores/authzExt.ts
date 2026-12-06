/**
 * 权限测试扩展状态：Scope / 去重配置 / API 提取规则 / 测试信息 / 报告导出。
 * 与 stores/authz.ts（目标/规则/运行）分离，防止单文件超出行数门禁。
 */

import { ref } from 'vue'

import { apiService } from '@/services/api'
import type {
  AuthzApiRule,
  AuthzAutoState,
  AuthzDedupConfig,
  AuthzImportResult,
  AuthzReportOutput,
  AuthzScopeEntry,
  AuthzTestInfo
} from '@/services/api/authzTypes'

const scopeEntries = ref<AuthzScopeEntry[]>([])
const dedupConfigs = ref<AuthzDedupConfig[]>([])
const apiRules = ref<AuthzApiRule[]>([])
const autoState = ref<AuthzAutoState>({ enabled: false, processedCount: 0 })
const testInfo = ref<AuthzTestInfo>({
  targetName: '',
  targetEntry: '',
  timeRange: '',
  tester: '',
  reportTitle: '',
  useDefaultTitle: true,
  reportSubtitle: '',
  screenshots: []
})
const loaded = ref(false)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function loadScopeEntries(): Promise<void> {
  scopeEntries.value = await apiService.authzListScopeEntries()
}

async function loadDedupConfigs(): Promise<void> {
  dedupConfigs.value = await apiService.authzListDedupConfigs()
}

async function loadApiRules(): Promise<void> {
  apiRules.value = await apiService.authzListApiRules()
}

async function loadAutoState(): Promise<void> {
  autoState.value = await apiService.authzGetAutoState()
}

async function loadTestInfo(): Promise<void> {
  testInfo.value = await apiService.authzGetTestInfo()
}

async function load(): Promise<void> {
  await Promise.all([
    loadScopeEntries(),
    loadDedupConfigs(),
    loadApiRules(),
    loadAutoState(),
    loadTestInfo()
  ])
  loaded.value = true
}

async function ensureLoaded(): Promise<void> {
  if (!loaded.value) {
    try {
      await load()
    } catch (error) {
      console.error('[authzExt] 加载失败:', messageOf(error))
    }
  }
}

async function saveScopeEntry(entry: AuthzScopeEntry): Promise<void> {
  await apiService.authzSaveScopeEntry(entry)
  await loadScopeEntries()
  await loadAutoState()
}

async function deleteScopeEntry(id: number): Promise<void> {
  await apiService.authzDeleteScopeEntry(id)
  await loadScopeEntries()
}

async function saveDedupConfig(config: AuthzDedupConfig): Promise<void> {
  await apiService.authzSaveDedupConfig(config)
  await loadDedupConfigs()
}

async function deleteDedupConfig(id: number): Promise<void> {
  await apiService.authzDeleteDedupConfig(id)
  await loadDedupConfigs()
}

async function saveApiRule(rule: AuthzApiRule): Promise<void> {
  await apiService.authzSaveApiRule(rule)
  await loadApiRules()
}

async function deleteApiRule(id: number): Promise<void> {
  await apiService.authzDeleteApiRule(id)
  await loadApiRules()
}

async function clearDedupKeys(): Promise<void> {
  await apiService.authzClearDedupKeys()
  await loadAutoState()
}

async function saveTestInfo(info: AuthzTestInfo): Promise<void> {
  await apiService.authzSaveTestInfo(info)
  testInfo.value = { ...info, screenshots: [...info.screenshots] }
}

async function clearTestInfo(): Promise<void> {
  await apiService.authzClearTestInfo()
  await loadTestInfo()
}

export const authzExtStore = {
  scopeEntries,
  dedupConfigs,
  apiRules,
  autoState,
  testInfo,
  loaded,
  load,
  ensureLoaded,
  loadScopeEntries,
  loadDedupConfigs,
  loadApiRules,
  loadAutoState,
  saveScopeEntry,
  deleteScopeEntry,
  saveDedupConfig,
  deleteDedupConfig,
  saveApiRule,
  deleteApiRule,
  clearDedupKeys,
  saveTestInfo,
  clearTestInfo
}

export type { AuthzImportResult, AuthzReportOutput }
