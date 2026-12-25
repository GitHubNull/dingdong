import { ipcApiService } from '@/services/api/ipcApiService'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'
import type { FileFilter } from '@/services/api'
import { filenameStamp } from '@/stores/datetimeFormat'

/** 报文/帧/代码另存统一在扩展名前插入本机时区时间戳（格式随全局日期时间设置）。 */
export function stampFileName(filename: string): string {
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return `${filename}-${filenameStamp()}`
  return `${filename.slice(0, dot)}-${filenameStamp()}${filename.slice(dot)}`
}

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
      const path = await ipcApiService.saveBinaryFile(data, { defaultPath: stampFileName(filename), filters })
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
