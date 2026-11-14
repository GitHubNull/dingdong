import { computed, ref } from 'vue'

import { ipcApiService } from '@/services/api/ipcApiService'
import type {
  CreateProjectInput,
  ProjectInfo,
  ProjectOperationState,
  ProjectSettings,
  ProjectSettingsInput,
  ProjectStatusEvent
} from '@/services/api/projectTypes'

type FlushHandler = () => Promise<void> | void

const info = ref<ProjectInfo | null>(null)
const settings = ref<ProjectSettings | null>(null)
const loading = ref(false)
const error = ref('')
const lastEventError = ref<string | null>(null)
const operation = ref<ProjectOperationState | null>(null)
const operationActive = computed(() => operation.value !== null)

const flushHandlers = new Set<FlushHandler>()
let initialized = false
let initPromise: Promise<void> | null = null
let listenersRegistered = false

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function registerProjectFlush(handler: FlushHandler): () => void {
  flushHandlers.add(handler)
  return () => flushHandlers.delete(handler)
}

async function flushProjectState(): Promise<void> {
  for (const handler of flushHandlers) {
    try {
      await handler()
    } catch (cause) {
      console.warn('Failed to flush project state:', messageOf(cause))
    }
  }
}

function registerListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true
  ipcApiService.onProjectStatusChanged((payload: ProjectStatusEvent) => {
    lastEventError.value = payload.error ?? null
    if (payload.operation) {
      operation.value = {
        operation: payload.operation,
        stage: payload.stage ?? '',
        progress: Math.max(0, Math.min(100, Number(payload.progress ?? 0)))
      }
    }
    if (!info.value) return
    info.value = {
      ...info.value,
      dirty: payload.dirty,
      saving: payload.saving,
      lastSavedAt: payload.lastSavedAt,
      revision: payload.revision,
      updatedAt: payload.updatedAt,
      path: payload.path,
      temporary: payload.temporary
    }
  })
}

async function importLegacyRepeaterState(): Promise<void> {
  const legacy = localStorage.getItem('dingdong_repeater_data')
  if (!legacy) return
  try {
    const current = await ipcApiService.getRepeaterState()
    if (current !== null && current !== undefined) {
      localStorage.removeItem('dingdong_repeater_data')
      return
    }
    const parsed: unknown = JSON.parse(legacy)
    await ipcApiService.saveRepeaterState(parsed)
    localStorage.removeItem('dingdong_repeater_data')
  } catch (cause) {
    console.warn('Failed to migrate legacy repeater state:', messageOf(cause))
  }
}

async function init(): Promise<void> {
  registerListeners()
  if (initialized) return
  if (initPromise) return initPromise
  const promise = (async () => {
    loading.value = true
    error.value = ''
    try {
      const [loadedInfo, loadedSettings] = await Promise.all([
        ipcApiService.getProjectInfo(),
        ipcApiService.getProjectSettings()
      ])
      info.value = loadedInfo
      settings.value = loadedSettings
      initialized = true
      await importLegacyRepeaterState()
    } catch (cause) {
      error.value = messageOf(cause)
      throw cause
    } finally {
      loading.value = false
      initPromise = null
    }
  })()
  initPromise = promise
  return promise
}

async function refresh(): Promise<void> {
  const [loadedInfo, loadedSettings] = await Promise.all([
    ipcApiService.getProjectInfo(),
    ipcApiService.getProjectSettings()
  ])
  info.value = loadedInfo
  settings.value = loadedSettings
}

async function newProject(input: CreateProjectInput): Promise<ProjectInfo> {
  await flushProjectState()
  const created = await ipcApiService.createProject(input)
  info.value = created
  return created
}

async function openProject(path: string): Promise<ProjectInfo> {
  await flushProjectState()
  const opened = await ipcApiService.openProject(path)
  info.value = opened
  return opened
}

function beginOperation(kind: string): void {
  operation.value = { operation: kind, stage: 'preparing', progress: 0 }
}

function finishOperation(): void {
  operation.value = null
}

async function save(): Promise<ProjectInfo> {
  await flushProjectState()
  const saved = await ipcApiService.saveProject()
  info.value = saved
  return saved
}

async function saveAs(path: string): Promise<ProjectInfo> {
  await flushProjectState()
  const saved = await ipcApiService.saveProjectAs(path)
  info.value = saved
  return saved
}

async function saveSettings(input: ProjectSettingsInput): Promise<ProjectSettings> {
  const saved = await ipcApiService.saveProjectSettings(input)
  settings.value = saved
  return saved
}

async function clearRecent(): Promise<ProjectSettings> {
  const saved = await ipcApiService.clearRecentProjects()
  settings.value = saved
  return saved
}

async function previewTempName(template: string): Promise<string> {
  return ipcApiService.previewTempProjectName(template)
}

async function pinConfigs(): Promise<ProjectInfo> {
  const saved = await ipcApiService.pinProjectConfigs()
  info.value = saved
  return saved
}

async function pickDirectory(): Promise<string> {
  return ipcApiService.pickDirectory()
}

export const projectStore = {
  info,
  settings,
  loading,
  error,
  lastEventError,
  operation,
  operationActive,
  beginOperation,
  finishOperation,
  init,
  refresh,
  newProject,
  openProject,
  save,
  saveAs,
  saveSettings,
  clearRecent,
  previewTempName,
  pinConfigs,
  pickDirectory,
  flush: flushProjectState
}
