import { ref } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { ProxyAutoConfig } from '@/services/api'
import { defaultProxyAutoConfig, normalizeProxyAutoConfig } from '@/services/api/proxyAutoTypes'

export function useProxyAutoModal() {
  const showModal = ref(false)
  const config = ref<ProxyAutoConfig>(defaultProxyAutoConfig())
  const saveError = ref('')
  const loaded = ref(false)

  const open = async () => {
    saveError.value = ''
    if (!loaded.value) {
      try {
        const loadedConfig = await ipcApiService.getProxyAutoConfig()
        config.value = loadedConfig
          ? normalizeProxyAutoConfig(loadedConfig)
          : defaultProxyAutoConfig()
        loaded.value = true
      } catch (error) {
        saveError.value = error instanceof Error ? error.message : String(error)
      }
    }
    showModal.value = true
  }

  const save = async (next: ProxyAutoConfig) => {
    try {
      saveError.value = ''
      config.value = normalizeProxyAutoConfig(await ipcApiService.setProxyAutoConfig(next))
      loaded.value = true
      showModal.value = false
    } catch (error) {
      saveError.value = error instanceof Error ? error.message : String(error)
    }
  }

  return { showModal, config, saveError, open, save }
}
