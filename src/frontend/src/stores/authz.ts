/**
 * 权限测试状态：目标/规则/配置/运行/结果，全部持久化（后端 SQLite）。
 * 事件订阅经 ipcApiService 的 authz 事件通道（Tauri/调试桥统一）。
 */

import { computed, ref } from 'vue'

import { apiService } from '@/services/api'
import type {
  AuthzConfig,
  AuthzProgressPayload,
  AuthzResultDetail,
  AuthzResultRow,
  AuthzRule,
  AuthzRun,
  AuthzStartParams,
  AuthzTarget
} from '@/services/api/authzTypes'

const DEFAULT_CONFIG: AuthzConfig = {
  threshold: 0.7,
  realtimeMode: true,
  requestTimeoutSecs: 30,
  maxConcurrent: 1,
  retryCount: 0,
  retryDelayMs: 1000,
  replayDelayMs: 0,
  autoTestEnabled: false,
  useTargetScope: false
}

const targets = ref<AuthzTarget[]>([])
const rules = ref<AuthzRule[]>([])
const config = ref<AuthzConfig>({ ...DEFAULT_CONFIG })
const threshold = computed(() => config.value.threshold)
const runs = ref<AuthzRun[]>([])
const currentResults = ref<AuthzResultRow[]>([])
const selectedRunId = ref<number | null>(null)
const running = ref(false)
const progress = ref<AuthzProgressPayload | null>(null)
const loading = ref(false)
const loaded = ref(false)
const eventsBound = ref(false)

const activeRule = computed(() => rules.value.find((rule) => rule.active && rule.enabled) ?? null)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function loadTargets(): Promise<void> {
  targets.value = await apiService.authzListTargets()
}

async function loadRules(): Promise<void> {
  rules.value = await apiService.authzListRules()
}

async function loadConfig(): Promise<void> {
  config.value = await apiService.authzGetConfig()
}

async function loadRuns(): Promise<void> {
  runs.value = await apiService.authzListRuns(100)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    await Promise.all([loadTargets(), loadRules(), loadConfig(), loadRuns()])
    loaded.value = true
  } catch (error) {
    console.error('[authz] 加载失败:', messageOf(error))
  } finally {
    loading.value = false
  }
}

async function ensureLoaded(): Promise<void> {
  if (!loaded.value) {
    await load()
  }
  bindEvents()
}

async function saveTarget(target: Parameters<typeof apiService.authzSaveTarget>[0]): Promise<number> {
  const id = await apiService.authzSaveTarget(target)
  await loadTargets()
  return id
}

async function deleteTarget(id: number): Promise<void> {
  await apiService.authzDeleteTarget(id)
  await loadTargets()
}

async function saveRule(rule: AuthzRule): Promise<number> {
  const id = await apiService.authzSaveRule(rule)
  await loadRules()
  return id
}

async function deleteRule(id: number): Promise<void> {
  await apiService.authzDeleteRule(id)
  await loadRules()
}

async function saveConfig(next: AuthzConfig): Promise<void> {
  await apiService.authzSaveConfig(next)
  config.value = { ...next }
}

async function startRun(params: AuthzStartParams): Promise<number> {
  const runId = await apiService.authzStartRun(params)
  running.value = true
  progress.value = { runId, completed: 0, total: 0, escalated: 0 }
  await loadRuns()
  return runId
}

async function cancelRun(): Promise<void> {
  const runId = progress.value?.runId ?? selectedRunId.value
  if (runId === null) return
  await apiService.authzCancelRun(runId)
}

async function selectRun(runId: number): Promise<void> {
  selectedRunId.value = runId
  currentResults.value = await apiService.authzListResults(runId)
}

async function deleteRun(id: number): Promise<void> {
  await apiService.authzDeleteRun(id)
  if (selectedRunId.value === id) {
    selectedRunId.value = null
    currentResults.value = []
  }
  await loadRuns()
}

async function getResultDetail(id: number): Promise<AuthzResultDetail | null> {
  return apiService.authzGetResultDetail(id)
}

function bindEvents(): void {
  if (eventsBound.value) return
  eventsBound.value = true
  apiService.onAuthzProgress(async (payload) => {
    progress.value = payload
    if (selectedRunId.value === payload.runId) {
      currentResults.value = await apiService.authzListResults(payload.runId)
    }
  })
  apiService.onAuthzTargetsChanged(async () => {
    await loadTargets()
  })
  apiService.onAuthzFinished(async (payload) => {
    running.value = false
    progress.value = null
    await loadRuns()
    if (selectedRunId.value === payload.runId) {
      currentResults.value = await apiService.authzListResults(payload.runId)
    }
  })
}

export const authzStore = {
  targets,
  rules,
  config,
  threshold,
  runs,
  currentResults,
  selectedRunId,
  running,
  progress,
  loading,
  loaded,
  activeRule,
  load,
  ensureLoaded,
  loadTargets,
  loadRules,
  loadRuns,
  saveTarget,
  deleteTarget,
  saveRule,
  deleteRule,
  saveConfig,
  startRun,
  cancelRun,
  selectRun,
  deleteRun,
  getResultDetail
}
