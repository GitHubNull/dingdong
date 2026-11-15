import { ref } from 'vue'

import { apiService } from '@/services/api'
import type { PluginFinding, PluginInfo } from '@/services/api'

const plugins = ref<PluginInfo[]>([])
const selectedId = ref('')
const loading = ref(false)
const findings = ref<PluginFinding[]>([])
let subscribed = false
let loadedOnce = false
let loadPromise: Promise<void> | null = null

function ensureSelection() {
  if (selectedId.value && plugins.value.some((plugin) => plugin.id === selectedId.value)) return
  selectedId.value = plugins.value[0]?.id ?? ''
}

async function load(): Promise<void> {
  loading.value = true
  try {
    plugins.value = await apiService.listPlugins()
    ensureSelection()
    loadedOnce = true
  } finally {
    loading.value = false
  }
}

/** 侧边栏与工作区共用列表：只拉一次，增删改等操作后由各自接口回写。 */
async function ensureLoaded(): Promise<void> {
  if (loadedOnce) return
  if (loadPromise) return loadPromise
  loadPromise = load().finally(() => {
    loadPromise = null
  })
  return loadPromise
}

async function add(path: string): Promise<PluginInfo> {
  const added = await apiService.addPlugin(path)
  plugins.value = await apiService.listPlugins()
  selectedId.value = added.id
  return added
}

async function remove(id: string): Promise<void> {
  await apiService.removePlugin(id)
  plugins.value = await apiService.listPlugins()
  ensureSelection()
}

async function setEnabled(id: string, enabled: boolean): Promise<void> {
  plugins.value = await apiService.setPluginEnabled(id, enabled)
  ensureSelection()
}

async function setPriority(id: string, priority: number): Promise<void> {
  plugins.value = await apiService.setPluginPriority(id, priority)
}

async function reload(id: string): Promise<void> {
  await apiService.reloadPlugin(id)
  plugins.value = await apiService.listPlugins()
  ensureSelection()
}

function subscribe(): void {
  if (subscribed) return
  subscribed = true
  apiService.onPluginStatusChanged((data: any) => {
    const target = plugins.value.find((plugin) => plugin.id === data?.id)
    if (target) {
      target.status = data.status
      target.lastError = data.error ?? null
    }
  })
  apiService.onPluginFinding((data: any) => {
    findings.value = [
      ...findings.value,
      {
        id: data.requestId,
        severity: data.severity,
        title: data.title,
        detail: data.detail
      }
    ].slice(-200)
  })
}

export const pluginsStore = {
  plugins,
  selectedId,
  loading,
  findings,
  load,
  ensureLoaded,
  add,
  remove,
  setEnabled,
  setPriority,
  reload,
  subscribe
}
