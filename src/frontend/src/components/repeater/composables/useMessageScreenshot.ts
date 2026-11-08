import { ref } from 'vue'
import { useI18n, type ComposerTranslation } from 'vue-i18n'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter } from '@/services/api/apiTypes'
import { buildExportFileName } from '@/utils/tableExport'
import { captureVisiblePng } from '@/utils/messageScreenshot'

const pngFilters = (t: ComposerTranslation): FileFilter[] => [{ name: t('repeater.shot.pngFilter'), extensions: ['png'] }]

type MessageType = 'request' | 'response'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useMessageScreenshot(
  getTarget: () => HTMLElement | null,
  type: MessageType
) {
  const { t } = useI18n()
  const capturing = ref(false)

  const capture = async (): Promise<Uint8Array | null> => {
    const target = getTarget()
    if (!target) {
      toast.error(t('repeater.shot.areaNotFound'))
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
        filters: pngFilters(t)
      })
      if (!path) return
      toast.success(t('repeater.shot.saved', { path }))
    } catch (error) {
      toast.error(t('repeater.shot.failed', { msg: messageOf(error) }))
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
      toast.success(t('repeater.shot.copied'))
    } catch (error) {
      toast.error(t('repeater.shot.copyFailed', { msg: messageOf(error) }))
    } finally {
      capturing.value = false
    }
  }

  return { capturing, saveScreenshot, copyScreenshot }
}
