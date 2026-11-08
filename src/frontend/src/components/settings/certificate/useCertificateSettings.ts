import { computed, onMounted, ref } from 'vue'
import { apiService } from '@/services/api/ipcApiService'
import { toast } from '@/composables/useToast'
import type { CertInfo, InstallResult } from './certificateTypes'
import { useI18n } from 'vue-i18n'

export function useCertificateSettings() {
  const { t } = useI18n()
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
      toast.error(t('settings.certToast.loadFailed', { msg: loadError.value }))
    } finally {
      loading.value = false
    }
  }

  async function downloadCert() {
    try {
      await apiService.openUrl('http://dingdong/')
    } catch (error) {
      toast.error(t('settings.certToast.openDownloadFailed', { msg: error instanceof Error ? error.message : String(error) }))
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
      installResult.value = { success: false, message: t('settings.certToast.installFailed'), details: message }
      toast.error(t('settings.certToast.installFailedMsg', { msg: message }))
    } finally {
      installing.value = false
    }
  }

  async function copyText(text: string, label: string) {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('settings.certToast.copied', { label }))
    } catch (error) {
      toast.error(t('settings.certToast.copyFailed', { msg: error instanceof Error ? error.message : String(error) }))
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
