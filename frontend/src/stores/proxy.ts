import { computed, ref } from 'vue'
import type { ProxyListenerConfig, ProxyStatus } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { DEFAULT_LISTENER, mergeProxyStatusEvent } from '@/utils/proxyListeners'

const POLL_INTERVAL = 5000

const status = ref<ProxyStatus | null>(null)
const configured = ref<ProxyListenerConfig[]>([])
const busy = ref(false)
const saving = ref(false)
const lastError = ref<string | null>(null)

let initialized = false
let pollTimer: ReturnType<typeof setInterval> | null = null

async function refresh(): Promise<void> {
  const next = await ipcApiService.getProxyStatus()
  status.value = mergeProxyStatusEvent(status.value, next)
}

async function loadConfig(): Promise<void> {
  const result = await ipcApiService.getProxyConfig()
  const listeners: ProxyListenerConfig[] = Array.isArray(result?.listeners) ? result.listeners : []
  configured.value = listeners.length > 0 ? listeners : [{ ...DEFAULT_LISTENER }]
}

function init(): void {
  if (initialized) return
  initialized = true

  ipcApiService.onProxyStatusChanged((payload) => {
    status.value = mergeProxyStatusEvent(status.value, payload ?? {})
  })

  void Promise.all([refresh(), loadConfig()]).catch((error) => {
    lastError.value = error instanceof Error ? error.message : String(error)
  })

  if (pollTimer === null) {
    pollTimer = setInterval(() => {
      if (busy.value || saving.value) return
      void refresh().catch(() => undefined)
    }, POLL_INTERVAL)
  }}

async function run(action: () => Promise<unknown>): Promise<void> {
  if (busy.value) return
  busy.value = true
  lastError.value = null
  try {
    await action()
    await refresh()
  } catch (error) {
    lastError.value = error instanceof Error ? error.message : String(error)
    throw error
  } finally {
    busy.value = false
  }
}

async function start(): Promise<void> {
  await run(() => ipcApiService.startProxy())
}

async function stop(): Promise<void> {
  await run(() => ipcApiService.stopProxy())
}

async function toggle(): Promise<void> {
  if (status.value?.running) {
    await stop()
  } else {
    await start()
  }
}

interface SaveListenersResult {
  success?: boolean
  running?: boolean
  port?: number
  restarted?: boolean
  listeners?: ProxyListenerConfig[]
}

async function saveListeners(listeners: ProxyListenerConfig[]): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  lastError.value = null
  try {
    const result = await ipcApiService.saveProxyListeners(listeners) as SaveListenersResult
    const saved = result?.listeners?.length ? result.listeners : listeners
    configured.value = saved
    status.value = mergeProxyStatusEvent(status.value, {
      running: result?.running,
      port: result?.port,
      listeners: saved.map((listener) => ({ ...listener, running: !!result?.running }))
    })
    return result?.restarted ?? false
  } catch (error) {
    lastError.value = error instanceof Error ? error.message : String(error)
    throw error
  } finally {
    saving.value = false
  }
}

export const proxyStore = {
  status,
  configured,
  busy,
  saving,
  lastError,
  running: computed(() => !!status.value?.running),
  captureCount: computed(() => status.value?.captureCount ?? 0),
  init,
  refresh,
  loadConfig,
  start,
  stop,
  toggle,
  saveListeners
}
