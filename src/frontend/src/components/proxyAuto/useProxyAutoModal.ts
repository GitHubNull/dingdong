import { ref } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { ProxyAutoConfig } from '@/services/api'
import { defaultProxyAutoConfig, normalizeProxyAutoConfig } from '@/services/api/proxyAutoTypes'

export function useProxyAutoModal() {
  const showModal = ref(false)
  const config = ref<ProxyAutoConfig>(defaultProxyAutoConfig())
  const saveError = ref('')

  const open = async () => {
    saveError.value = ''
    try {
      const loadedConfig = await ipcApiService.getProxyAutoConfig()
      config.value = loadedConfig
        ? normalizeProxyAutoConfig(loadedConfig)
        : defaultProxyAutoConfig()
    } catch (error) {
      saveError.value = error instanceof Error ? error.message : String(error)
    }
    showModal.value = true
  }

  const save = async (next: ProxyAutoConfig) => {
    try {
      saveError.value = ''
      config.value = normalizeProxyAutoConfig(await ipcApiService.setProxyAutoConfig(next))
      showModal.value = false
    } catch (error) {
      saveError.value = error instanceof Error ? error.message : String(error)
    }
  }

  return { showModal, config, saveError, open, save }
}
