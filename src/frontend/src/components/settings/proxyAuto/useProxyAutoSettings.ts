import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import {
  normalizeProxyAutoConfig,
  defaultProxyAutoConfig,
  type ProxyAutoConfig
} from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useProxyAutoSettings() {
  const { t } = useI18n()
  const config = ref<ProxyAutoConfig>(defaultProxyAutoConfig())
  const loading = ref(true)
  const saving = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      const loaded = await ipcApiService.getProxyAutoConfig()
      config.value = loaded ? normalizeProxyAutoConfig(loaded) : defaultProxyAutoConfig()
    } catch (cause) {
      toast.error(t('proxyAuto.modal.saveFailed', { message: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  async function save(payload: ProxyAutoConfig): Promise<boolean> {
    saving.value = true
    try {
      const saved = await ipcApiService.setProxyAutoConfig(payload)
      config.value = normalizeProxyAutoConfig(saved)
      toast.success(t('proxyAuto.modal.saved'))
      return true
    } catch (cause) {
      toast.error(t('proxyAuto.modal.saveFailed', { message: messageOf(cause) }))
      return false
    } finally {
      saving.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return {
    config,
    loading,
    saving,
    load,
    save
  }
}
