import { computed, onMounted, reactive, ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import { i18n } from '@/i18n'
import {
  DEFAULT_NETWORK_SETTINGS,
  type ClientCertStatus,
  type NetworkSaveResult,
  type NetworkSectionName
} from '@/services/api/networkTypes'
import type { ConnectionsSection, DnsSection, HttpSection, TlsSection } from '@/services/api/networkTypes'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const t = (key: string, params?: Record<string, unknown>): string =>
  (i18n.global.t as (key: string, named?: Record<string, unknown>) => string)(key, params)

const loadedSnapshot = new Map<NetworkSectionName, string>()

type SectionForm = ConnectionsSection | HttpSection | TlsSection | DnsSection

type SectionOf<K extends NetworkSectionName> = K extends 'connections'
  ? ConnectionsSection
  : K extends 'http'
    ? HttpSection
    : K extends 'tls'
      ? TlsSection
      : DnsSection

export function useNetworkSection<K extends NetworkSectionName>(section: K) {
  const loading = ref(false)
  const saving = ref(false)
  const loaded = ref(false)
  const form = reactive(cloneDefaults(section)) as SectionOf<K>
  const clientCertStatuses = ref<ClientCertStatus[]>([])

  const dirty = computed(() => {
    const snapshot = loadedSnapshot.get(section)
    return snapshot !== undefined && JSON.stringify(form) !== snapshot
  })

  async function load(): Promise<void> {
    loading.value = true
    try {
      const dto = await ipcApiService.getNetworkConfig()
      Object.assign(form, dto.config[section])
      clientCertStatuses.value = dto.clientCertStatuses ?? []
      loadedSnapshot.set(section, JSON.stringify(form))
      loaded.value = true
    } catch (error) {
      toast.error(t('settings.network.common.loadFailed', { message: messageOf(error) }))
    } finally {
      loading.value = false
    }
  }

  async function save(): Promise<boolean> {
    saving.value = true
    try {
      const result = await saveSection(section, form)
      Object.assign(form, result.config[section])
      loadedSnapshot.set(section, JSON.stringify(form))
      if (result.restarted) {
        toast.success(t('settings.network.common.saveOkRestarted'))
      } else {
        toast.success(t('settings.network.common.saveOk'))
      }
      if (section === 'tls') {
        const dto = await ipcApiService.getNetworkConfig()
        clientCertStatuses.value = dto.clientCertStatuses ?? []
      }
      return true
    } catch (cause) {
      toast.error(t('settings.network.common.saveFailed', { message: messageOf(cause) }))
      return false
    } finally {
      saving.value = false
    }
  }

  function reset(): void {
    const saved = loadedSnapshot.get(section)
    if (!saved) return
    Object.assign(form, JSON.parse(saved) as SectionForm)
  }

  onMounted(() => {
    void load()
  })

  return { loading, saving, loaded, dirty, clientCertStatuses, form, load, save, reset }
}

function cloneDefaults(section: NetworkSectionName): SectionForm {
  return JSON.parse(JSON.stringify(DEFAULT_NETWORK_SETTINGS[section])) as SectionForm
}

function saveSection(section: NetworkSectionName, form: SectionForm): Promise<NetworkSaveResult> {
  switch (section) {
    case 'connections':
      return ipcApiService.saveNetworkConnections(form as ConnectionsSection)
    case 'http':
      return ipcApiService.saveNetworkHttp(form as HttpSection)
    case 'tls':
      return ipcApiService.saveNetworkTls(form as TlsSection)
    case 'dns':
      return ipcApiService.saveNetworkDns(form as DnsSection)
  }
}
