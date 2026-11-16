import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import { normalizeInterceptConfig } from '@/components/panels/composables/interceptConfigMapper'
import { defaultInterceptConfig, type InterceptConfig } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useInterceptSettings() {
  const { t } = useI18n()
  const config = ref<InterceptConfig>(defaultInterceptConfig())
  const interceptEnabled = ref(false)
  const loading = ref(true)
  const saving = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      const [loaded, status] = await Promise.all([
        ipcApiService.getInterceptConfig(),
        ipcApiService.getInterceptStatus()
      ])
      config.value = normalizeInterceptConfig(loaded)
      interceptEnabled.value = status.enabled
    } catch (cause) {
      toast.error(t('settings.interceptPage.loadFailed', { message: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  async function save(payload: InterceptConfig): Promise<boolean> {
    saving.value = true
    try {
      const saved = await ipcApiService.setInterceptConfig(payload)
      config.value = normalizeInterceptConfig(saved)
      toast.success(t('settings.interceptPage.saved'))
      return true
    } catch (cause) {
      toast.error(t('settings.interceptPage.saveFailed', { message: messageOf(cause) }))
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
    interceptEnabled,
    loading,
    saving,
    load,
    save
  }
}
