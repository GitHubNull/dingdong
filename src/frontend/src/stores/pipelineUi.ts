import { reactive, ref, watch } from 'vue'

import { HOOK_POINTS, type HookPoint } from '@/services/api/pipelineTypes'

export type HookCollapseState = Partial<Record<HookPoint, boolean>>

export interface PipelineUiPrefs {
  leftCollapsed: boolean
  rightCollapsed: boolean
  showMinimap: boolean
  /** 左栏「流水线图」整区竖向收起（只留区头，把高度让给节点面板）。 */
  graphsCollapsed: boolean
  /** 左栏各钩子分组各自的竖向收起状态。 */
  collapsedHooks: HookCollapseState
}

const STORAGE_KEY = 'dingdong.pipeline-ui.v1'

const DEFAULT_PREFS: PipelineUiPrefs = {
  leftCollapsed: false,
  rightCollapsed: false,
  showMinimap: true,
  graphsCollapsed: false,
  collapsedHooks: {}
}

function sanitizeHooks(raw: unknown): HookCollapseState {
  if (!raw || typeof raw !== 'object') return {}
  const value = raw as Record<string, unknown>
  const result: HookCollapseState = {}
  for (const hook of HOOK_POINTS) {
    if (value[hook] === true) result[hook] = true
  }
  return result
}

function sanitize(raw: unknown): PipelineUiPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS, collapsedHooks: {} }
  const value = raw as Record<string, unknown>
  return {
    leftCollapsed: value.leftCollapsed === true,
    rightCollapsed: value.rightCollapsed === true,
    showMinimap: value.showMinimap !== false,
    graphsCollapsed: value.graphsCollapsed === true,
    collapsedHooks: sanitizeHooks(value.collapsedHooks)
  }
}

function load(): PipelineUiPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS, collapsedHooks: {} }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? sanitize(JSON.parse(raw)) : { ...DEFAULT_PREFS, collapsedHooks: {} }
  } catch {
    return { ...DEFAULT_PREFS, collapsedHooks: {} }
  }
}

const prefs = reactive<PipelineUiPrefs>(load())
const zoom = ref(1)

function persist(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    }
  } catch {
    // 存储不可用（隐私模式等）时仅保留内存态
  }
}

watch(prefs, persist, { deep: true, flush: 'sync' })

function toggleLeft(): void {
  prefs.leftCollapsed = !prefs.leftCollapsed
}
function toggleRight(): void {
  prefs.rightCollapsed = !prefs.rightCollapsed
}
function toggleMinimap(): void {
  prefs.showMinimap = !prefs.showMinimap
}
function toggleGraphs(): void {
  prefs.graphsCollapsed = !prefs.graphsCollapsed
}
function toggleHook(hook: HookPoint): void {
  prefs.collapsedHooks = {
    ...prefs.collapsedHooks,
    [hook]: !prefs.collapsedHooks[hook]
  }
}
function setAllHooksCollapsed(collapsed: boolean): void {
  const next: HookCollapseState = {}
  if (collapsed) {
    for (const hook of HOOK_POINTS) next[hook] = true
  }
  prefs.collapsedHooks = next
}
function setZoom(value: number): void {
  zoom.value = Number.isFinite(value) && value > 0 ? value : 1
}
function resetForTests(): void {
  Object.assign(prefs, { ...DEFAULT_PREFS, collapsedHooks: {} })
  zoom.value = 1
}

export const pipelineUi = {
  prefs,
  zoom,
  toggleLeft,
  toggleRight,
  toggleMinimap,
  toggleGraphs,
  toggleHook,
  setAllHooksCollapsed,
  setZoom,
  resetForTests
}
