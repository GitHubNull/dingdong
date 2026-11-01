import { computed, onMounted, ref } from 'vue'
import { apiService } from '@/services/api/ipcApiService'
import { toast } from '@/composables/useToast'
import type { CertInfo, InstallResult } from './certificateTypes'

export function useCertificateSettings() {
  const certInfo = ref<CertInfo | null>(null)
  const loading = ref(true)
  const loadError = ref('')
  const installing = ref(false)
  const showConfirm = ref(false)
  const installResult = ref<InstallResult | null>(null)
  const certReady = computed(() => Boolean(certInfo.value?.exists))

  async function loadCertInfo() {
    loading.value = true
    loadError.value = ''
    try {
      certInfo.value = await apiService.getCACertificateInfo()
    } catch (error) {
      loadError.value = error instanceof Error ? error.message : String(error)
      toast.error(`加载证书信息失败: ${loadError.value}`)
    } finally {
      loading.value = false
    }
  }

  async function downloadCert() {
    try {
      await apiService.openUrl('http://dingdong/')
    } catch (error) {
      toast.error(`打开证书下载页失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  function installCert() {
    if (!certReady.value || installing.value) return
    showConfirm.value = true
  }

  async function onConfirmInstall() {
    showConfirm.value = false
    installing.value = true
    installResult.value = null
    try {
      const result: InstallResult = await apiService.installCACertificate()
      installResult.value = result
      if (result.success) {
        toast.success(result.message)
      } else {
        toast.warning(result.message)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      installResult.value = { success: false, message: '安装失败', details: message }
      toast.error(`安装失败: ${message}`)
    } finally {
      installing.value = false
    }
  }

  async function copyText(text: string, label: string) {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label}已复制`)
    } catch (error) {
      toast.error(`复制失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  onMounted(loadCertInfo)

  return {
    certInfo,
    certReady,
    loading,
    loadError,
    installing,
    showConfirm,
    installResult,
    loadCertInfo,
    downloadCert,
    installCert,
    onConfirmInstall,
    copyText
  }
}
