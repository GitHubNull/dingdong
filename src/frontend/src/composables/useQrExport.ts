import { ref } from 'vue'
import { toPng } from 'html-to-image'
import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api'
import { dataUrlToBytes } from '@/utils/tableScreenshot'
import { filenameStamp } from '@/stores/datetimeFormat'

const INVALID_FILENAME = /[\\/:*?"<>|\s]+/g

export function qrExportFileName(nickname: string, ip: string | null): string {
  const name = nickname.replace(INVALID_FILENAME, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  const host = (ip ?? 'lan').replace(INVALID_FILENAME, '-')
  return `dingdong-qr-${name || 'dingdong'}-${host}-${filenameStamp()}.png`
}

export function useQrExport() {
  const exporting = ref(false)

  async function exportQr(element: HTMLElement | null, nickname: string, ip: string | null) {
    if (!element || exporting.value) return
    exporting.value = true
    try {
      await waitForImages(element)
      // CSP 禁止 fetch(data:...)，字体不嵌入，与表格截图保持一致
      const dataUrl = await toPng(element, {
        pixelRatio: 3,
        backgroundColor: '#0b0e13',
        skipFonts: true,
        cacheBust: false
      })
      await ipcApiService.saveBinaryFile(dataUrlToBytes(dataUrl), {
        defaultPath: qrExportFileName(nickname, ip),
        filters: [{ name: 'PNG', extensions: ['png'] }]
      })
      toast.success(i18n.global.t('mobile.qr.exported'))
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      toast.error(`${i18n.global.t('mobile.qr.exportFail')}: ${detail}`)
    } finally {
      exporting.value = false
    }
  }

  return { exporting, exportQr }
}

async function waitForImages(element: HTMLElement) {
  const images = Array.from(element.querySelectorAll('img'))
  await Promise.all(
    images.map((image) =>
      typeof image.decode === 'function' ? image.decode().catch(() => undefined) : Promise.resolve()
    )
  )
}
