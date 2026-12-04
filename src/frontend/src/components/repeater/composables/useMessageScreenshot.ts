import { ref } from 'vue'
import { useI18n, type ComposerTranslation } from 'vue-i18n'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter } from '@/services/api/apiTypes'
import { buildExportFileName } from '@/utils/tableExport'
import {
  captureFullMessagePng,
  captureVisiblePng,
  FullShotBlankError,
  FullShotTooLargeError,
  type FullShotOptions
} from '@/utils/messageScreenshot'

const pngFilters = (t: ComposerTranslation): FileFilter[] => [{ name: t('repeater.shot.pngFilter'), extensions: ['png'] }]

type MessageType = 'request' | 'response'
type ShotMode = 'visible' | 'full'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useMessageScreenshot(
  getTarget: () => HTMLElement | null,
  type: MessageType,
  getFullOptions?: () => FullShotOptions | null
) {
  const { t } = useI18n()
  const capturing = ref(false)

  const capture = async (mode: ShotMode): Promise<Uint8Array | null> => {
    if (mode === 'full') {
      const opts = getFullOptions?.()
      if (!opts) {
        toast.error(t('repeater.shot.areaNotFound'))
        return null
      }
      return captureFullMessagePng(opts)
    }
    const target = getTarget()
    if (!target) {
      toast.error(t('repeater.shot.areaNotFound'))
      return null
    }
    return captureVisiblePng(target)
  }

  const reportError = (error: unknown, copy: boolean) => {
    if (error instanceof FullShotTooLargeError) {
      toast.error(t('repeater.shot.fullTooLarge'))
      return
    }
    if (error instanceof FullShotBlankError) {
      toast.error(t('repeater.shot.fullBlank'))
      return
    }
    toast.error(t(copy ? 'repeater.shot.copyFailed' : 'repeater.shot.failed', { msg: messageOf(error) }))
  }

  const saveShot = async (mode: ShotMode) => {
    if (capturing.value) return
    capturing.value = true
    if (mode === 'full') toast.info(t('repeater.shot.fullGenerating'))
    try {
      const png = await capture(mode)
      if (!png) return
      const name = mode === 'full' ? `${type}-message-full` : `${type}-message`
      const path = await ipcApiService.saveBinaryFile(png, {
        defaultPath: buildExportFileName(name, 'png'),
        filters: pngFilters(t)
      })
      if (!path) return
      toast.success(t('repeater.shot.saved', { path }))
    } catch (error) {
      reportError(error, false)
    } finally {
      capturing.value = false
    }
  }

  const copyShot = async (mode: ShotMode) => {
    if (capturing.value) return
    capturing.value = true
    if (mode === 'full') toast.info(t('repeater.shot.fullGenerating'))
    try {
      const png = await capture(mode)
      if (!png) return
      await ipcApiService.copyImageToClipboard(png)
      toast.success(t('repeater.shot.copied'))
    } catch (error) {
      reportError(error, true)
    } finally {
      capturing.value = false
    }
  }

  return {
    capturing,
    saveVisibleShot: () => saveShot('visible'),
    copyVisibleShot: () => copyShot('visible'),
    saveFullShot: () => saveShot('full'),
    copyFullShot: () => copyShot('full')
  }
}
