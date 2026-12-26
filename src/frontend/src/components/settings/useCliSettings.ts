import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import type { CliSettingsInput, CliSettingsView } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function normalizePort(value: number | string | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0
}

function isLoopbackHost(host: string): boolean {
  const normalized = host.trim().toLowerCase()
  if (normalized === '::1') return true
  return /^127(?:\.\d{1,3}){3}$/.test(normalized)
}

const SOURCE_KEYS: Record<string, string> = {
  default: 'settings.cliPage.sourceDefault',
  config: 'settings.cliPage.sourceConfig',
  env: 'settings.cliPage.sourceEnv',
  legacy_web_debug: 'settings.cliPage.sourceLegacyWebDebug'
}

export function useCliSettings() {
  const { t } = useI18n()
  const view = ref<CliSettingsView | null>(null)
  const loading = ref(true)
  const saving = ref(false)
  const generating = ref(false)
  const copying = ref(false)
  const enabled = ref(true)
  const listenHost = ref('127.0.0.1')
  const listenPort = ref(1421)
  const remoteEnabled = ref(false)
  const remoteError = ref('')
  const newToken = ref<string | null>(null)
  const showGenerateConfirm = ref(false)

  function syncDraft(): void {
    const current = view.value
    if (!current) return
    enabled.value = current.enabled
    listenHost.value = current.listenHost
    listenPort.value = current.listenPort
    remoteEnabled.value = current.remoteEnabled
    remoteError.value = ''
  }

  const dirty = computed(() => {
    const current = view.value
    if (!current) return false
    return (
      enabled.value !== current.enabled ||
      listenHost.value.trim() !== current.listenHost ||
      normalizePort(listenPort.value) !== current.listenPort ||
      remoteEnabled.value !== current.remoteEnabled
    )
  })

  const statusText = computed(() => {
    const runtime = view.value?.runtime
    if (!runtime) return t('settings.cliPage.stopped')
    if (runtime.error) return t('settings.cliPage.startFailed')
    return runtime.running ? t('settings.cliPage.running') : t('settings.cliPage.stopped')
  })

  const statusVariant = computed<'success' | 'danger' | 'secondary'>(() => {
    const runtime = view.value?.runtime
    if (!runtime) return 'secondary'
    if (runtime.error) return 'danger'
    return runtime.running ? 'success' : 'secondary'
  })

  const listenAddress = computed(() => {
    const runtime = view.value?.runtime
    if (!runtime) return ''
    return runtime.boundAddr || `${runtime.effectiveHost}:${runtime.effectivePort}`
  })

  const buildHint = computed(() =>
    t(
      view.value?.runtime.buildProfile === 'dev'
        ? 'settings.cliPage.buildDevHint'
        : 'settings.cliPage.buildReleaseHint'
    )
  )

  const sourceHint = computed(() => {
    const source = view.value?.runtime.enabledSource ?? 'default'
    return t(SOURCE_KEYS[source] ?? SOURCE_KEYS.default)
  })

  const tokenDisplay = computed(() => {
    const current = view.value
    if (!current?.tokenSet) return t('settings.cliPage.tokenUnset')
    return current.tokenMasked
  })

  async function load(): Promise<void> {
    loading.value = true
    try {
      view.value = await ipcApiService.getCliSettings()
      syncDraft()
    } catch (cause) {
      toast.error(t('settings.page.loadFailed', { message: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  function resetDraft(): void {
    syncDraft()
  }

  function handleRemoteToggle(next: boolean): void {
    if (next && !view.value?.tokenSet) {
      remoteEnabled.value = false
      remoteError.value = t('settings.cliPage.remoteTokenRequired')
      toast.error(remoteError.value)
      return
    }
    remoteEnabled.value = next
    remoteError.value = ''
  }

  async function handleSave(): Promise<void> {
    const current = view.value
    if (!current || saving.value) return
    if (remoteEnabled.value && !current.tokenSet) {
      remoteError.value = t('settings.cliPage.remoteTokenRequired')
      toast.error(remoteError.value)
      return
    }
    const host = listenHost.value.trim()
    if (!host) {
      toast.error(t('settings.cliPage.invalidHost'))
      return
    }
    const port = normalizePort(listenPort.value)
    if (port < 1 || port > 65535) {
      toast.error(t('settings.cliPage.invalidPort'))
      return
    }
    if (!current.tokenSet && !isLoopbackHost(host)) {
      toast.error(t('settings.cliPage.nonLoopbackTokenRequired'))
      return
    }
    const input: CliSettingsInput = {
      enabled: enabled.value,
      listenHost: host,
      listenPort: port,
      remoteEnabled: remoteEnabled.value
    }
    saving.value = true
    try {
      view.value = await ipcApiService.saveCliSettings(input)
      syncDraft()
      toast.success(t('settings.page.saved'))
    } catch (cause) {
      toast.error(t('settings.page.saveFailed', { message: messageOf(cause) }))
    } finally {
      saving.value = false
    }
  }

  async function writeClipboard(token: string): Promise<void> {
    await navigator.clipboard.writeText(token)
    toast.success(t('settings.cliPage.tokenCopied'))
  }

  async function copyStoredToken(): Promise<void> {
    if (!view.value?.tokenSet || copying.value) return
    copying.value = true
    try {
      const token = await ipcApiService.getCliToken()
      if (!token.trim()) {
        toast.error(t('settings.cliPage.tokenEmpty'))
        return
      }
      await writeClipboard(token)
    } catch (cause) {
      toast.error(t('settings.cliPage.tokenCopyFailed', { message: messageOf(cause) }))
    } finally {
      copying.value = false
    }
  }

  async function copyNewToken(): Promise<void> {
    if (!newToken.value) return
    try {
      await writeClipboard(newToken.value)
    } catch (cause) {
      toast.error(t('settings.cliPage.tokenCopyFailed', { message: messageOf(cause) }))
    }
  }

  function requestGenerateToken(): void {
    if (generating.value) return
    showGenerateConfirm.value = true
  }

  async function confirmGenerateToken(): Promise<void> {
    showGenerateConfirm.value = false
    if (generating.value) return
    generating.value = true
    try {
      const result = await ipcApiService.generateCliToken()
      view.value = result.settings
      newToken.value = result.token
      remoteError.value = ''
      toast.success(t('settings.cliPage.tokenGenerated'))
    } catch (cause) {
      toast.error(t('settings.cliPage.tokenGenerateFailed', { message: messageOf(cause) }))
    } finally {
      generating.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return {
    view,
    loading,
    saving,
    generating,
    copying,
    enabled,
    listenHost,
    listenPort,
    remoteEnabled,
    remoteError,
    newToken,
    showGenerateConfirm,
    dirty,
    statusText,
    statusVariant,
    listenAddress,
    buildHint,
    sourceHint,
    tokenDisplay,
    resetDraft,
    handleRemoteToggle,
    handleSave,
    copyStoredToken,
    copyNewToken,
    requestGenerateToken,
    confirmGenerateToken
  }
}
