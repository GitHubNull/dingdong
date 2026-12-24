/**
 * 报文查看器 PNG 截图宿主服务：库内置截图+标注的保存/复制接管。
 * 保存走系统对话框，复制走 Tauri 剪贴板（WebView 无 PNG 剪贴板）。
 */

import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function createViewerScreenshotServices() {
  const { t } = useI18n()
  return {
    saveBlob: async (blob: Blob, filename: string) => {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const path = await ipcApiService.saveBinaryFile(bytes, {
        defaultPath: filename,
        filters: [{ name: t('repeater.shot.pngFilter'), extensions: ['png'] }]
      })
      if (path) toast.success(t('repeater.shot.saved', { path }))
    },
    copyBlob: async (blob: Blob) => {
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        await ipcApiService.copyImageToClipboard(bytes)
        toast.success(t('repeater.shot.copied'))
        return true
      } catch (cause) {
        toast.error(t('repeater.shot.copyFailed', { msg: messageOf(cause) }))
        return false
      }
    }
  }
}
