/**
 * 流水线状态：分层配置草稿（用户级 / 项目级）、保存与清除、图选中态、试算与脚本编译封装。
 * 双作用域逻辑对齐 environmentStore：该层缺失时回退有效值作为草稿基线。
 * 配置变更经防抖记录撤销/重做历史（上限 50 步）；右侧栏页签与帮助定位也归本 store。
 */

import { computed, ref, watch } from 'vue'

import type { ScopedSettingsDto, SettingsScope } from '@/services/api'
import { apiService } from '@/services/api'
import {
  defaultPipelineConfig,
  normalizePipelineConfig,
  type HookPoint,
  type ManualActivationMode,
  type PipelineConfig,
  type PipelineGraph,
  type PipelineImportOutcome,
  type PipelineScript,
  type PipelineTestRunResult
} from '@/services/api/pipelineTypes'
import type { PipelineTestRunInput } from '@/services/api/pipelineTauriApi'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'
import {
  enforceExclusiveEnabled,
  setGraphEnabled as graphOpsSetGraphEnabled,
  setGraphHook as graphOpsSetGraphHook
} from '@/components/pipeline/graphOps'
import { migrateConfig } from '@/components/pipeline/graphBoundary'
import { createPipelineHistory } from './pipelineHistory'

export type PipelineRightTab = 'config' | 'debug' | 'help'

const scope = ref<SettingsScope>('user')
const dto = ref<ScopedSettingsDto | null>(null)
const config = ref<PipelineConfig>(defaultPipelineConfig())
const savedSnapshot = ref(JSON.stringify(config.value))
const loading = ref(false)
const saving = ref(false)
const loaded = ref(false)
const selectedGraphId = ref('')
const selectedNodeId = ref('')
const goAvailable = ref<boolean | null>(null)
const rightTab = ref<PipelineRightTab>('config')
const helpTopic = ref('')
/** 帮助定位请求序号：同一节点重复点「?」也能让帮助面板重新定位。 */
const helpRequest = ref(0)
/** 整份草稿被替换（加载/撤销/导入）时自增，画布据此强制重建（含位置恢复）。 */
const revision = ref(0)

const history = createPipelineHistory()
let restoring = false

watch(
  config,
  () => {
    if (restoring) return
    history.schedule(JSON.stringify(config.value))
  },
  { deep: true, flush: 'sync' }
)

const dirty = computed(() => JSON.stringify(config.value) !== savedSnapshot.value)
const projectOverride = computed(() => !!dto.value?.project)
const canUndo = history.canUndo
const canRedo = history.canRedo

const selectedGraph = computed<PipelineGraph | null>(
  () => config.value.graphs.find((graph) => graph.id === selectedGraphId.value) ?? null
)

function graphsByHook(hook: HookPoint): PipelineGraph[] {
  return config.value.graphs.filter((graph) => graph.hook === hook)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
function replaceConfig(next: PipelineConfig): void {
  restoring = true
  try {
    config.value = next
  } finally {
    restoring = false
  }
  revision.value += 1
}

function reconcileSelection(): void {
  if (!config.value.graphs.some((graph) => graph.id === selectedGraphId.value)) {
    selectedGraphId.value = config.value.graphs[0]?.id ?? ''
    selectedNodeId.value = ''
  }
  const graph = config.value.graphs.find((item) => item.id === selectedGraphId.value)
  if (selectedNodeId.value && !graph?.nodes.some((node) => node.id === selectedNodeId.value)) {
    selectedNodeId.value = ''
  }
}

function adopt(next: ScopedSettingsDto): void {
  dto.value = next
  const level = scope.value === 'user' ? next.user : next.project
  const draft = normalizePipelineConfig((level ?? next.effective) as PipelineConfig)
  migrateConfig(draft)
  replaceConfig(draft)
  savedSnapshot.value = JSON.stringify(draft)
  history.reset(savedSnapshot.value)
  reconcileSelection()
}

function applyHistorySnapshot(snapshot: string): void {
  const parsed = normalizePipelineConfig(JSON.parse(snapshot) as PipelineConfig)
  migrateConfig(parsed)
  replaceConfig(parsed)
  reconcileSelection()
}

function undo(): boolean {
  const target = history.undo(JSON.stringify(config.value))
  if (target === null) return false
  applyHistorySnapshot(target)
  return true
}

function redo(): boolean {
  const target = history.redo(JSON.stringify(config.value))
  if (target === null) return false
  applyHistorySnapshot(target)
  return true
}

async function load(): Promise<void> {
  loading.value = true
  try {
    adopt(await apiService.getScopedSettings('pipeline'))
    loaded.value = true
    const warnings = dto.value?.warnings ?? []
    if (warnings.length) toast.warning(warnings.join('；'))
  } catch (error) {
    toast.error(i18n.global.t('pipeline.store.loadFailed', { message: messageOf(error) }))
  } finally {
    loading.value = false
  }
}

async function ensureLoaded(): Promise<void> {
  if (loaded.value || loading.value) return
  await load()
}

async function setScope(next: SettingsScope): Promise<void> {
  if (scope.value === next) return
  scope.value = next
  await load()
}

async function save(): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  try {
    const payload = JSON.parse(JSON.stringify(config.value)) as PipelineConfig
    adopt(await apiService.saveScopedSettings('pipeline', scope.value, payload))
    notifyScopedSettingsChanged('pipeline')
    toast.success(i18n.global.t('pipeline.store.saved'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('pipeline.store.saveFailed', { message: messageOf(error) }))
    return false
  } finally {
    saving.value = false
  }
}

async function clearProject(): Promise<boolean> {
  try {
    adopt(await apiService.clearScopedProject('pipeline'))
    notifyScopedSettingsChanged('pipeline')
    toast.success(i18n.global.t('pipeline.store.projectCleared'))
    return true
  } catch (error) {
    toast.error(i18n.global.t('pipeline.store.clearFailed', { message: messageOf(error) }))
    return false
  }
}

function selectGraph(id: string): void {
  selectedGraphId.value = id
  selectedNodeId.value = ''
}

function selectNode(id: string): void {
  selectedNodeId.value = id
}

/** 钩子启用互斥：启用一张图自动停用同钩子其他图；返回被停用的图 ID。 */
function setGraphEnabled(graphId: string, enabled: boolean): string[] {
  return graphOpsSetGraphEnabled(config.value, graphId, enabled)
}

/** 调整图钩子；启用图移入已有启用图的钩子时会停用目标钩子原启用图。 */
function setGraphHook(graphId: string, hook: HookPoint): string[] {
  return graphOpsSetGraphHook(config.value, graphId, hook)
}

/** 切换手动流水线激活模式；切到互斥激活时停用多余的启用手动图（保留第一张），返回被停用图 ID。 */
function setManualActivation(mode: ManualActivationMode): string[] {
  const previous = config.value.manualActivation ?? 'multi'
  config.value.manualActivation = mode
  if (mode === previous || mode !== 'exclusive') return []
  const seen = new Set<string>()
  const disabled: string[] = []
  for (const graph of config.value.graphs) {
    if (graph.hook !== 'manual' || !graph.enabled) continue
    if (seen.has('manual')) {
      graph.enabled = false
      disabled.push(graph.id)
    } else {
      seen.add('manual')
    }
  }
  return disabled
}

/** 设置页写回手动激活模式：草稿无未保存改动时同步值（互斥模式停用多余启用手动图）并重置基线
 * （不进撤销历史）；有改动或当前编辑项目级覆盖时不改草稿（设置页写的是用户级）。 */
function adoptExternalManualActivation(mode: ManualActivationMode): void {
  if (!loaded.value || dirty.value || scope.value !== 'user') return
  restoring = true
  try {
    config.value.manualActivation = mode
    if (mode === 'exclusive') enforceExclusiveEnabled(config.value)
    savedSnapshot.value = JSON.stringify(config.value)
    history.reset(savedSnapshot.value)
  } finally {
    restoring = false
  }
}

function setRightTab(tab: PipelineRightTab): void {
  rightTab.value = tab
}

function openHelp(topicId: string): void {
  helpTopic.value = topicId
  helpRequest.value += 1
  rightTab.value = 'help'
}

async function validate(): Promise<string | null> {
  try {
    const payload = JSON.parse(JSON.stringify(config.value)) as PipelineConfig
    await apiService.pipelineValidate(payload)
    return null
  } catch (error) {
    return messageOf(error)
  }
}

function testRun(input: PipelineTestRunInput): Promise<PipelineTestRunResult> {
  return apiService.pipelineTestRun(input)
}

function injectRun(graph: PipelineGraph, nodeId: string): Promise<PipelineTestRunResult> {
  const scripts = JSON.parse(JSON.stringify(config.value.scripts)) as PipelineConfig['scripts']
  return apiService.pipelineInjectRun({ graph, nodeId, scripts })
}

function exportYaml(kind: 'graph' | 'config', graphId?: string): Promise<string> {
  const payload = JSON.parse(JSON.stringify(config.value)) as PipelineConfig
  return apiService.pipelineExportYaml(payload, kind, graphId ?? null)
}

async function importYaml(
  yaml: string,
  mode: 'merge' | 'replace' = 'merge'
): Promise<PipelineImportOutcome> {
  const current = JSON.parse(JSON.stringify(config.value)) as PipelineConfig
  const outcome = await apiService.pipelineImportYaml(yaml, current, mode)
  const merged = normalizePipelineConfig(outcome.config)
  migrateConfig(merged)
  replaceConfig(merged)
  reconcileSelection()
  history.reset(JSON.stringify(config.value))
  return outcome
}

async function compileScript(script: PipelineScript): Promise<string | null> {
  try {
    await apiService.pipelineCompileScript(script)
    return null
  } catch (error) {
    return messageOf(error)
  }
}

async function ensureGoAvailable(): Promise<boolean> {
  if (goAvailable.value !== null) return goAvailable.value
  try {
    goAvailable.value = await apiService.pipelineGoAvailable()
  } catch {
    goAvailable.value = false
  }
  return goAvailable.value
}

export const pipelineStore = {
  scope,
  dto,
  config,
  loading,
  saving,
  loaded,
  dirty,
  projectOverride,
  selectedGraphId,
  selectedNodeId,
  selectedGraph,
  goAvailable,
  rightTab,
  helpTopic,
  helpRequest,
  revision,
  canUndo,
  canRedo,
  graphsByHook,
  load,
  ensureLoaded,
  setScope,
  save,
  clearProject,
  selectGraph,
  selectNode,
  setGraphEnabled,
  setGraphHook,
  setManualActivation,
  adoptExternalManualActivation,
  setRightTab,
  openHelp,
  undo,
  redo,
  validate,
  testRun,
  injectRun,
  exportYaml,
  importYaml,
  compileScript,
  ensureGoAvailable
}
