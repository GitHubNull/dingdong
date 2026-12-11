/**
 * 权限测试「测试」页工作台状态：基准报文编辑器草稿、扁平越权记录、
 * 运行配置（模式/角色/载荷，与运行配置页签共享）、布局与超时。
 * 对标 repeaterManger 主页：点基准行加载报文，发送=按当前运行配置跑一次越权。
 */

import { computed, reactive, ref } from 'vue'

import { apiService } from '@/services/api'
import type { RequestItem } from '@/services/api'
import type {
  AuthzIdPayload,
  AuthzResultListItem,
  AuthzRunMode,
  AuthzTargetDetail
} from '@/services/api/authzTypes'
import { authzStore } from '@/stores/authz'
import {
  blankRequest,
  buildTargetSeqMap,
  requestToTargetInput,
  resultDetailToMessages,
  targetDetailToBaselineResponse,
  targetDetailToRequest
} from '@/components/authz/authzMessage'
import { parseMessageBytes } from '@/components/repeater/composables/messageBytes'

export type AuthzViewMode = 'tabs' | 'horizontal' | 'vertical'

const FLAT_LIMIT = 5000

const selectedTargetId = ref<number | null>(null)
const selectedResultId = ref<number | null>(null)
const filterTargetId = ref<number | null>(null)
const targetQuery = ref('')
const resultQuery = ref('')
const viewMode = ref<AuthzViewMode>('horizontal')
const requestTimeoutSecs = ref(30)

const draftRequest = ref<RequestItem | null>(null)
const draftResponse = ref<RequestItem | null>(null)
const loadedTarget = ref<AuthzTargetDetail | null>(null)
const editorDirty = ref(false)

const flatResults = ref<AuthzResultListItem[]>([])
const flatLoading = ref(false)
const resultSeqById = computed(() => buildTargetSeqMap(flatResults.value))

/** 运行配置：与「运行配置」页签双向共享。 */
const runConfig = reactive({
  mode: 'horizontal' as AuthzRunMode,
  sessionIds: [] as string[],
  baselineSessionId: null as string | null,
  includeAnonymous: false,
  payload: { location: 'query', key: '', values: [] } as AuthzIdPayload
})

const sendError = ref('')
const eventsBound = ref(false)
let progressTimer: ReturnType<typeof setTimeout> | undefined
/** 手动发送后待回填响应的运行；token 同时兜住 finished 早于 startRun 返回的竞态。 */
let sendPreviewToken: {
  targetId: number
  runId: number | null
  finishedRunId: number | null
} | null = null

const canSend = computed(() => {
  if (!draftRequest.value || authzStore.running.value) return false
  if (runConfig.mode === 'idReplace') {
    return Boolean(runConfig.payload.key) && runConfig.payload.values.length > 0
  }
  return true
})

const filteredTargets = computed(() => {
  const query = targetQuery.value.trim().toLowerCase()
  if (!query) return authzStore.targets.value
  return authzStore.targets.value.filter((target) =>
    `${target.id} ${target.method} ${target.url} ${target.api}`.toLowerCase().includes(query)
  )
})

const filteredResults = computed(() => {
  const query = resultQuery.value.trim().toLowerCase()
  if (!query) return flatResults.value
  return flatResults.value.filter((row) =>
    `${row.method} ${row.url} ${row.api} ${row.sessionName} ${row.statusCode} ${row.note}`
      .toLowerCase()
      .includes(query)
  )
})

const resultStats = computed(() => {
  const rows = filteredResults.value
  const durations = rows.map((row) => row.durationMs)
  return {
    total: rows.length,
    escalated: rows.filter((row) => row.judgment === 'escalated').length,
    notEscalated: rows.filter((row) => row.judgment === 'notEscalated').length,
    pending: rows.filter((row) => row.judgment === 'pending').length,
    error: rows.filter((row) => row.judgment === 'error').length,
    maxMs: durations.length ? Math.max(...durations) : 0,
    minMs: durations.length ? Math.min(...durations) : 0,
    avgMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0
  }
})

async function loadAllResults(): Promise<void> {
  flatLoading.value = true
  try {
    flatResults.value = await apiService.authzListAllResults(filterTargetId.value, FLAT_LIMIT)
  } finally {
    flatLoading.value = false
  }
}

function syncTimeoutFromConfig(): void {
  requestTimeoutSecs.value = authzStore.config.value.requestTimeoutSecs || 30
}

/** 点选基准行：加载原始报文 + 基线响应，越权记录过滤为该目标。 */
async function selectTarget(id: number): Promise<void> {
  selectedTargetId.value = id
  selectedResultId.value = null
  editorDirty.value = false
  const detail = await apiService.authzGetTarget(id)
  if (!detail) return
  loadedTarget.value = detail
  draftRequest.value = targetDetailToRequest(detail)
  draftResponse.value = targetDetailToBaselineResponse(detail)
  filterTargetId.value = id
  await loadAllResults()
}

/** 点选记录行：右侧显示该次请求/响应报文。 */
async function selectResult(id: number): Promise<void> {
  selectedResultId.value = id
  editorDirty.value = false
  const detail = await authzStore.getResultDetail(id)
  if (!detail) return
  const messages = resultDetailToMessages(detail)
  draftRequest.value = messages.request
  draftResponse.value = messages.response
}

/** 新建请求：空白模板进编辑器。 */
function newRequest(): void {
  selectedTargetId.value = null
  selectedResultId.value = null
  loadedTarget.value = null
  draftRequest.value = blankRequest()
  draftResponse.value = null
  editorDirty.value = false
}

/** 清空：仅清当前请求/响应区（不动表格）。 */
function clearEditor(): void {
  selectedResultId.value = null
  loadedTarget.value = null
  draftRequest.value = null
  draftResponse.value = null
  editorDirty.value = false
}

/** 编辑器字节回写：重新解析为 RequestItem。 */
function updateDraftRequestBytes(bytes: Uint8Array): void {
  const draft = draftRequest.value
  if (!draft) return
  const parsed = parseMessageBytes(draft, 'request', bytes)
  if (parsed) {
    draftRequest.value = parsed
    editorDirty.value = true
  }
}

/**
 * 发送=跑一次越权：编辑器当前内容落库为目标（更新或新建），
 * 同步超时配置后按当前运行配置启动运行。
 */
async function sendFromEditor(): Promise<void> {
  const draft = draftRequest.value
  if (!draft || !canSend.value) return
  sendError.value = ''
  try {
    const targetId = await authzStore.saveTarget(requestToTargetInput(draft, loadedTarget.value))
    selectedTargetId.value = targetId
    filterTargetId.value = targetId
    selectedResultId.value = null
    loadedTarget.value = await apiService.authzGetTarget(targetId)
    editorDirty.value = false
    if (requestTimeoutSecs.value !== authzStore.config.value.requestTimeoutSecs) {
      await authzStore.saveConfig({
        ...authzStore.config.value,
        requestTimeoutSecs: requestTimeoutSecs.value
      })
    }
    const token = { targetId, runId: null as number | null, finishedRunId: null as number | null }
    sendPreviewToken = token
    // 未选角色且未启用匿名时按匿名发送一次（无基线会话即原样发送），避免按钮无提示禁用
    const includeAnonymous = runConfig.includeAnonymous || runConfig.sessionIds.length === 0
    const runId = await authzStore.startRun({
      targetId,
      mode: runConfig.mode,
      sessionIds: [...runConfig.sessionIds],
      baselineSessionId: runConfig.baselineSessionId,
      includeAnonymous,
      payload: runConfig.mode === 'idReplace' ? { ...runConfig.payload } : null,
      threshold: null,
      ruleId: null
    })
    token.runId = runId
    await loadAllResults()
    // 极快运行时 finished 可能先于 startRun 返回，此处补触发回填
    if (sendPreviewToken === token && token.finishedRunId === runId) {
      sendPreviewToken = null
      await previewRunResponse(runId, targetId)
    }
  } catch (error) {
    sendPreviewToken = null
    sendError.value = error instanceof Error ? error.message : String(error)
    throw error
  }
}

/** 运行结束后把本次真实回放响应（优先基线行，否则 seq 最小行）刷到右侧响应面板，不动请求草稿。 */
async function previewRunResponse(runId: number, targetId: number): Promise<void> {
  // 运行期间用户已手动切换目标或记录时不抢占面板
  if (selectedTargetId.value !== targetId || selectedResultId.value !== null) return
  const rows = await apiService.authzListResults(runId)
  const first = [...rows].sort(
    (a, b) => Number(b.isBaseline) - Number(a.isBaseline) || a.seq - b.seq
  )[0]
  if (!first) {
    draftResponse.value = loadedTarget.value
      ? targetDetailToBaselineResponse(loadedTarget.value)
      : null
    return
  }
  const detail = await authzStore.getResultDetail(first.id)
  if (!detail || selectedTargetId.value !== targetId || selectedResultId.value !== null) return
  draftResponse.value = resultDetailToMessages(detail).response
}

async function clearRuns(): Promise<void> {
  await apiService.authzClearRuns()
  flatResults.value = []
  selectedResultId.value = null
  await authzStore.loadRuns()
}

async function removeTarget(id: number): Promise<void> {
  await authzStore.deleteTarget(id)
  if (selectedTargetId.value === id) {
    selectedTargetId.value = null
    clearEditor()
    filterTargetId.value = null
  }
  await loadAllResults()
}

function bindEvents(): void {
  if (eventsBound.value) return
  eventsBound.value = true
  apiService.onAuthzProgress(() => {
    if (progressTimer !== undefined) return
    progressTimer = setTimeout(() => {
      progressTimer = undefined
      void loadAllResults()
    }, 500)
  })
  apiService.onAuthzFinished(async (payload) => {
    await authzStore.loadRuns()
    await loadAllResults()
    const token = sendPreviewToken
    if (!token) return
    if (token.runId === null) {
      token.finishedRunId = payload.runId
    } else if (token.runId === payload.runId) {
      sendPreviewToken = null
      await previewRunResponse(payload.runId, token.targetId)
    }
  })
}

async function ensureLoaded(): Promise<void> {
  await authzStore.ensureLoaded()
  syncTimeoutFromConfig()
  bindEvents()
  await loadAllResults()
}

export const authzTestStore = {
  selectedTargetId,
  selectedResultId,
  filterTargetId,
  targetQuery,
  resultQuery,
  viewMode,
  requestTimeoutSecs,
  draftRequest,
  draftResponse,
  loadedTarget,
  editorDirty,
  flatResults,
  flatLoading,
  resultSeqById,
  runConfig,
  sendError,
  canSend,
  filteredTargets,
  filteredResults,
  resultStats,
  ensureLoaded,
  loadAllResults,
  selectTarget,
  selectResult,
  newRequest,
  clearEditor,
  updateDraftRequestBytes,
  sendFromEditor,
  clearRuns,
  removeTarget,
  setFilterTarget(id: number | null): void {
    filterTargetId.value = id
    void loadAllResults()
  }
}
