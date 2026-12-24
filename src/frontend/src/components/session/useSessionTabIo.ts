import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import type { SessionTabKey } from '@/services/api/sessionTypes'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { sessionStore } from '@/stores/session'

const EXPORT_PREFIXES: Record<SessionTabKey, string> = {
  fieldDefs: 'dingdong-session-fields',
  plans: 'dingdong-session-plans',
  defaultFields: 'dingdong-session-default-fields'
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** 会话子页签导入导出：导入/导出前先把未保存修改落盘（失败中止），导入为合并去重。 */
export function useSessionTabIo() {
  const { t } = useI18n()
  const { success, error: toastError } = useToast()
  const importing = ref(false)
  const exporting = ref(false)

  async function ensureSaved(): Promise<boolean> {
    if (!sessionStore.dirty.value) return true
    return sessionStore.save()
  }

  async function exportTab(tab: SessionTabKey): Promise<void> {
    if (exporting.value) return
    exporting.value = true
    try {
      if (!(await ensureSaved())) return
      const yaml = await sessionStore.exportTabYaml(tab)
      const path = await apiService.saveBinaryFile(new TextEncoder().encode(yaml), {
        defaultPath: buildTimestampedFileName(EXPORT_PREFIXES[tab], 'yaml'),
        filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
      })
      if (path) success(t('session.io.exported'))
    } catch (cause) {
      toastError(t('session.io.exportFailed', { message: messageOf(cause) }))
    } finally {
      exporting.value = false
    }
  }

  async function importTab(tab: SessionTabKey): Promise<void> {
    if (importing.value) return
    importing.value = true
    try {
      if (!(await ensureSaved())) return
      const path = await apiService.openFileDialog([
        { name: 'YAML', extensions: ['yaml', 'yml'] }
      ])
      if (!path) return
      const yaml = decodeBase64Text(await apiService.readTextFile(path))
      const outcome = await sessionStore.importTabYaml(tab, yaml, sessionStore.scope.value)
      success(t('session.io.imported', { count: outcome.imported }))
      if (outcome.skipped > 0) {
        toastError(t('session.io.importSkipped', { count: outcome.skipped }))
      }
    } catch (cause) {
      toastError(t('session.io.importFailed', { message: messageOf(cause) }))
    } finally {
      importing.value = false
    }
  }

  return { importing, exporting, exportTab, importTab }
}
