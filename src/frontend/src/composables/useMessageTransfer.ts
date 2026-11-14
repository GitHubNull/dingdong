import { ipcApiService } from '@/services/api/ipcApiService'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import type { FileFilter } from '@/services/api'

export interface DownloadTextOptions {
  content: string
  filename: string
  filters?: FileFilter[]
}

export interface DownloadBytesOptions {
  data: Uint8Array
  filename: string
  filters?: FileFilter[]
}

export function useMessageTransfer() {
  async function copyText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text)
  }

  async function saveFile(data: Uint8Array, filename: string, filters: FileFilter[]): Promise<string> {
    try {
      const path = await ipcApiService.saveBinaryFile(data, { defaultPath: filename, filters })
      if (!path) return ''
      toast.success(i18n.global.t('common.saveFile.saved', { path }))
      return path
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      toast.error(i18n.global.t('common.saveFile.failed', { msg }))
      return ''
    }
  }

  async function downloadText({ content, filename, filters }: DownloadTextOptions): Promise<string> {
    return saveFile(
      new TextEncoder().encode(content),
      filename,
      filters ?? [{ name: i18n.global.t('common.saveFile.txtFilter'), extensions: ['txt'] }]
    )
  }

  async function downloadBytes({ data, filename, filters }: DownloadBytesOptions): Promise<string> {
    return saveFile(
      data,
      filename,
      filters ?? [{ name: i18n.global.t('common.saveFile.binFilter'), extensions: ['bin'] }]
    )
  }

  return { copyText, downloadText, downloadBytes }
}
