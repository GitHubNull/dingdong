import { computed, ref } from 'vue'
import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import type { ProxyListenerConfig, ProxyStatus } from '@/services/api'
import type { FirewallStatus } from '@/services/api/firewallTypes'
import { ipcApiService } from '@/services/api/ipcApiService'
import { DEFAULT_LISTENER, mergeProxyStatusEvent } from '@/utils/proxyListeners'

const POLL_INTERVAL = 5000

const status = ref<ProxyStatus | null>(null)
const configured = ref<ProxyListenerConfig[]>([])
const busy = ref(false)
const saving = ref(false)
const lastError = ref<string | null>(null)
const firewall = ref<FirewallStatus | null>(null)
const firewallBusy = ref(false)

let initialized = false
let pollTimer: ReturnType<typeof setInterval> | null = null
let firewallPromptedThisSession = false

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
  void refreshFirewall()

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

async function refreshFirewall(): Promise<FirewallStatus | null> {
  try {
    firewall.value = await ipcApiService.getFirewallStatus()
  } catch {
    firewall.value = null
  }
  return firewall.value
}

async function ensureFirewall(auto: boolean): Promise<FirewallStatus | null> {
  if (firewallBusy.value) return firewall.value
  firewallBusy.value = true
  try {
    firewall.value = await ipcApiService.ensureFirewallRule(auto)
    if (firewall.value?.rulePresent) {
      toast.success(i18n.global.t('settings.proxyPage.firewallAdded'))
    } else {
      toast.warning(i18n.global.t('settings.proxyPage.firewallCancelled'))
    }
    return firewall.value
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
    return null
  } finally {
    firewallBusy.value = false
  }
}

/** 代理启动后调用：Windows 且规则缺失时自动走一次 UAC；已提示过则只给设置指引。 */
async function maybePromptFirewall(): Promise<void> {
  if (firewallPromptedThisSession) return
  const current = firewall.value ?? (await refreshFirewall())
  if (!current || !current.supported || current.rulePresent) return
  if (!current.autoPrompted) {
    firewallPromptedThisSession = true
    await ensureFirewall(true)
  } else {
    toast.warning(i18n.global.t('settings.proxyPage.firewallMissingHint'))
  }
}

async function start(): Promise<void> {
  await run(() => ipcApiService.startProxy())
  void maybePromptFirewall()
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
  firewall,
  firewallBusy,
  running: computed(() => !!status.value?.running),
  captureCount: computed(() => status.value?.captureCount ?? 0),
  init,
  refresh,
  loadConfig,
  refreshFirewall,
  ensureFirewall,
  start,
  stop,
  toggle,
  saveListeners
}
