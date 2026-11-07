import { reactive, ref } from 'vue'

import { apiService } from '@/services/api'
import type { PluginFinding, PluginInfo, PluginLogEntry } from '@/services/api'

const MAX_OUTPUT_ENTRIES = 500

const plugins = ref<PluginInfo[]>([])
const selectedId = ref('')
const loading = ref(false)
const outputs = reactive(new Map<string, PluginLogEntry[]>())
const findings = ref<PluginFinding[]>([])
let subscribed = false

function ensureSelection() {
  if (selectedId.value && plugins.value.some((plugin) => plugin.id === selectedId.value)) return
  selectedId.value = plugins.value[0]?.id ?? ''
}

async function load(): Promise<void> {
  loading.value = true
  try {
    plugins.value = await apiService.listPlugins()
    ensureSelection()
  } finally {
    loading.value = false
  }
}

async function add(path: string): Promise<PluginInfo> {
  const added = await apiService.addPlugin(path)
  plugins.value = await apiService.listPlugins()
  selectedId.value = added.id
  return added
}

async function remove(id: string): Promise<void> {
  await apiService.removePlugin(id)
  outputs.delete(id)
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

async function loadOutput(id: string): Promise<void> {
  const page = await apiService.getPluginOutput(id)
  outputs.set(id, page.entries.slice(-MAX_OUTPUT_ENTRIES))
}

function appendOutput(id: string, entry: PluginLogEntry) {
  const list = outputs.get(id) ?? []
  list.push(entry)
  if (list.length > MAX_OUTPUT_ENTRIES) list.splice(0, list.length - MAX_OUTPUT_ENTRIES)
  outputs.set(id, list)
}

async function clearOutput(id: string): Promise<void> {
  await apiService.clearPluginOutput(id)
  outputs.set(id, [])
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
  apiService.onPluginOutput((data: any) => {
    if (data?.id && data.entry) appendOutput(data.id, data.entry)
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
  outputs,
  findings,
  load,
  add,
  remove,
  setEnabled,
  setPriority,
  reload,
  loadOutput,
  clearOutput,
  subscribe
}
