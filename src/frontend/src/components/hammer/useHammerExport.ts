/** 并发测试结果导出（HTML / Markdown 报告）：统一走时间戳文件名与保存对话框。 */

import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useToast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { hammerStore } from '@/stores/hammer'

import { buildHtmlReport, buildMarkdownReport } from './hammerExport'

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function useHammerExport() {
  const { t } = useI18n()
  const { success, error: toastError } = useToast()
  const exporting = ref(false)

  async function saveExport(
    defaultPath: string,
    content: string,
    filters: Array<{ name: string; extensions: string[] }>
  ): Promise<void> {
    exporting.value = true
    try {
      const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(content), {
        defaultPath,
        filters
      })
      if (path) success(t('hammer.panel.exported', { path }))
    } catch (cause) {
      toastError(t('hammer.panel.exportFailed', { msg: messageOf(cause) }))
    } finally {
      exporting.value = false
    }
  }

  async function exportHtml(): Promise<void> {
    await saveExport(
      buildTimestampedFileName('dingdong-hammer-report', 'html'),
      buildHtmlReport(hammerStore.rows.value),
      [{ name: 'HTML', extensions: ['html'] }]
    )
  }

  async function exportMd(): Promise<void> {
    await saveExport(
      buildTimestampedFileName('dingdong-hammer-report', 'md'),
      buildMarkdownReport(hammerStore.rows.value),
      [{ name: 'Markdown', extensions: ['md'] }]
    )
  }

  return { exporting, exportHtml, exportMd }
}
