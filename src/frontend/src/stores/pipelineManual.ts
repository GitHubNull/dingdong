/**
 * 手动流水线临时结果仓库（仅内存，不写 DB/工程/YAML）：
 * - 结果按 `${requestId}:${side}` 存储，只保存 ok=true 的成功结果；
 * - 每次运行开始先清旧结果/作废旧激活令牌并递增 runToken（并发 later-wins）；
 * - 可见查看器引用计数：运行成功时仅当该请求仍可见才写一次性激活令牌；
 * - 查看器卸载不清结果（仅注销可见并作废未消费令牌）；切换工程时清空全部。
 */

import { reactive } from 'vue'

import type {
  PipelineGraph,
  PipelineManualRunInput,
  PipelineManualRunResult,
  PipelineManualSide,
  RequestItem
} from '@/services/api'
import { apiService } from '@/services/api'

export interface ManualResultEntry {
  requestId: string
  side: PipelineManualSide
  result: PipelineManualRunResult
  graphId: string
  graphName: string
  ranAt: number
}

export interface ManualRunDialogState {
  open: boolean
  request: RequestItem | null
  side: PipelineManualSide
}

export interface ManualBindingDialogState {
  open: boolean
  mode: 'new' | 'change'
  sourceRequest: RequestItem | null
  result: PipelineManualRunResult | null
  decryptGraphId?: string
  decryptGraphName?: string
  currentEncryptGraphId?: string
  onPick?: (graph: PipelineGraph) => void
}

const SIDES: PipelineManualSide[] = ['request', 'response']

const state = reactive({
  results: {} as Record<string, ManualResultEntry>,
  runTokens: {} as Record<string, number>,
  visible: {} as Record<string, number>,
  activations: {} as Record<string, number>
})

const runDialog = reactive<ManualRunDialogState>({
  open: false,
  request: null,
  side: 'request'
})

const bindingDialog = reactive<ManualBindingDialogState>({
  open: false,
  mode: 'new',
  sourceRequest: null,
  result: null
})

export function manualResultKey(requestId: number | string, side: PipelineManualSide): string {
  return `${String(requestId)}:${side}`
}

function getResult(
  requestId: number | string,
  side: PipelineManualSide
): ManualResultEntry | null {
  return state.results[manualResultKey(requestId, side)] ?? null
}

function registerVisible(requestId: number | string): void {
  const id = String(requestId)
  state.visible[id] = (state.visible[id] ?? 0) + 1
}

function unregisterVisible(requestId: number | string): void {
  const id = String(requestId)
  const next = (state.visible[id] ?? 0) - 1
  if (next > 0) {
    state.visible[id] = next
    return
  }
  delete state.visible[id]
  // 切走/卸载后尚未消费的激活令牌作废（结果保留，返回后仅动态显示页签）。
  for (const side of SIDES) delete state.activations[manualResultKey(id, side)]
}

function pendingActivationFor(
  requestId: number | string
): { side: PipelineManualSide } | null {
  const id = String(requestId)
  for (const side of SIDES) {
    const key = manualResultKey(id, side)
    if (state.activations[key] !== undefined) return { side }
  }
  return null
}

function consumeActivation(requestId: number | string): { side: PipelineManualSide } | null {
  const id = String(requestId)
  for (const side of SIDES) {
    const key = manualResultKey(id, side)
    const token = state.activations[key]
    if (token === undefined) continue
    delete state.activations[key]
    if (state.runTokens[key] === token && state.results[key]) return { side }
  }
  return null
}

function clearResult(requestId: number | string, side: PipelineManualSide): void {
  const key = manualResultKey(requestId, side)
  delete state.results[key]
  delete state.activations[key]
}

async function runManual(
  input: PipelineManualRunInput,
  meta: { graphId?: string; graphName?: string } = {}
): Promise<PipelineManualRunResult> {
  const key = manualResultKey(input.requestId, input.side)
  const token = (state.runTokens[key] ?? 0) + 1
  state.runTokens[key] = token
  delete state.results[key]
  delete state.activations[key]
  const result = await apiService.pipelineManualRun(input)
  if (state.runTokens[key] !== token) return result
  if (result.ok) {
    const requestId = String(result.requestId ?? input.requestId)
    state.results[key] = {
      requestId,
      side: input.side,
      result,
      graphId: result.graphId || meta.graphId || input.graphId,
      graphName: result.graphName || meta.graphName || '',
      ranAt: Date.now()
    }
    if ((state.visible[requestId] ?? 0) > 0) {
      state.activations[key] = token
    }
  }
  return result
}

function openRunDialog(request: RequestItem, side: PipelineManualSide = 'request'): void {
  runDialog.open = true
  runDialog.request = request
  runDialog.side = side
}

function closeRunDialog(): void {
  runDialog.open = false
  runDialog.request = null
  runDialog.side = 'request'
}

function openBindingDialog(
  payload: Omit<ManualBindingDialogState, 'open'> & Partial<Pick<ManualBindingDialogState, 'mode'>>
): void {
  bindingDialog.open = true
  bindingDialog.mode = payload.mode ?? 'new'
  bindingDialog.sourceRequest = payload.sourceRequest
  bindingDialog.result = payload.result
  bindingDialog.decryptGraphId = payload.decryptGraphId
  bindingDialog.decryptGraphName = payload.decryptGraphName
  bindingDialog.currentEncryptGraphId = payload.currentEncryptGraphId
  bindingDialog.onPick = payload.onPick
}

function closeBindingDialog(): void {
  bindingDialog.open = false
  bindingDialog.mode = 'new'
  bindingDialog.sourceRequest = null
  bindingDialog.result = null
  bindingDialog.decryptGraphId = undefined
  bindingDialog.decryptGraphName = undefined
  bindingDialog.currentEncryptGraphId = undefined
  bindingDialog.onPick = undefined
}

/** 切换/重置工程：清空全部结果与令牌（不动可见计数，由存活查看器自行维护）。 */
function resetAll(): void {
  for (const key of Object.keys(state.results)) delete state.results[key]
  for (const key of Object.keys(state.runTokens)) delete state.runTokens[key]
  for (const key of Object.keys(state.activations)) delete state.activations[key]
  closeRunDialog()
  closeBindingDialog()
}

function resetForTests(): void {
  resetAll()
  for (const key of Object.keys(state.visible)) delete state.visible[key]
  runDialog.open = false
  runDialog.request = null
  runDialog.side = 'request'
}

export const pipelineManual = {
  state,
  runDialog,
  bindingDialog,
  manualResultKey,
  getResult,
  registerVisible,
  unregisterVisible,
  pendingActivationFor,
  consumeActivation,
  clearResult,
  runManual,
  openRunDialog,
  closeRunDialog,
  openBindingDialog,
  closeBindingDialog,
  resetAll,
  resetForTests
}
