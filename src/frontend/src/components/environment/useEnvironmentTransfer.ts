import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ipcApiService } from '@/services/api/ipcApiService'
import { useToast } from '@/composables/useToast'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { environmentStore } from '@/stores/environment'

export function useEnvironmentTransfer(targetEnvironmentId: () => string | null) {
  const { t } = useI18n()
  const { success, error: toastError, warning: toastWarning } = useToast()

  const importing = ref(false)
  const exporting = ref(false)
  const importConfirmOpen = ref(false)
  const pendingImport = ref('')

  async function importFile(): Promise<void> {
    if (importing.value) return
    importing.value = true
    try {
      const path = await ipcApiService.openFileDialog([
        { name: 'YAML', extensions: ['yaml', 'yml'] }
      ])
      if (!path) return
      const base64 = await ipcApiService.readTextFile(path)
      pendingImport.value = decodeBase64Text(base64)
      importConfirmOpen.value = true
    } catch (cause) {
      toastError(t('environment.panel.importFailed', { message: messageOf(cause) }))
    } finally {
      importing.value = false
    }
  }

  async function confirmImport(): Promise<void> {
    importConfirmOpen.value = false
    const yaml = pendingImport.value
    pendingImport.value = ''
    if (!yaml) return
    try {
      const outcome = await environmentStore.importYaml(
        yaml,
        environmentStore.scope.value,
        targetEnvironmentId()
      )
      if (outcome.importedArgs > 0 || outcome.importedEnvironments > 0) {
        success(
          t('environment.panel.importDone', {
            args: outcome.importedArgs,
            envs: outcome.importedEnvironments
          })
        )
      }
      if (outcome.skippedArgs > 0 || outcome.skippedEnvironments > 0) {
        toastWarning(
          t('environment.panel.importSkipped', {
            args: outcome.skippedArgs,
            envs: outcome.skippedEnvironments
          })
        )
      }
    } catch (cause) {
      toastError(t('environment.panel.importFailed', { message: messageOf(cause) }))
    }
  }

  async function exportFile(): Promise<void> {
    if (exporting.value) return
    exporting.value = true
    try {
      const yaml = await environmentStore.exportYaml()
      const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(yaml), {
        defaultPath: buildTimestampedFileName('dingdong-environment', 'yaml'),
        filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
      })
      if (path) success(t('environment.panel.exported'))
    } catch (cause) {
      toastError(t('environment.panel.exportFailed', { message: messageOf(cause) }))
    } finally {
      exporting.value = false
    }
  }

  return {
    importing,
    exporting,
    importConfirmOpen,
    importFile,
    confirmImport,
    exportFile
  }
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
