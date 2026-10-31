import { ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter } from '@/services/api/apiTypes'
import { buildExportFileName } from '@/utils/tableExport'
import { captureVisiblePng } from '@/utils/messageScreenshot'

const PNG_FILTERS: FileFilter[] = [{ name: 'PNG 图片', extensions: ['png'] }]

type MessageType = 'request' | 'response'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useMessageScreenshot(
  getTarget: () => HTMLElement | null,
  type: MessageType
) {
  const capturing = ref(false)

  const capture = async (): Promise<Uint8Array | null> => {
    const target = getTarget()
    if (!target) {
      toast.error('未找到报文内容区域')
      return null
    }
    return captureVisiblePng(target)
  }

  const saveScreenshot = async () => {
    if (capturing.value) return
    capturing.value = true
    try {
      const png = await capture()
      if (!png) return
      const path = await ipcApiService.saveBinaryFile(png, {
        defaultPath: buildExportFileName(`${type}-message`, 'png'),
        filters: PNG_FILTERS
      })
      if (!path) return
      toast.success(`截图已保存到 ${path}`)
    } catch (error) {
      toast.error(`截图失败：${messageOf(error)}`)
    } finally {
      capturing.value = false
    }
  }

  const copyScreenshot = async () => {
    if (capturing.value) return
    capturing.value = true
    try {
      const png = await capture()
      if (!png) return
      await ipcApiService.copyImageToClipboard(png)
      toast.success('截图已复制到剪贴板')
    } catch (error) {
      toast.error(`复制截图失败：${messageOf(error)}`)
    } finally {
      capturing.value = false
    }
  }

  return { capturing, saveScreenshot, copyScreenshot }
}
