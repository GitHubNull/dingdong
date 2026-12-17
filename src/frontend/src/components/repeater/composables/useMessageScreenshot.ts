import { ref } from 'vue'
import { useI18n, type ComposerTranslation } from 'vue-i18n'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter } from '@/services/api/apiTypes'
import { buildExportFileName } from '@/utils/tableExport'
import {
  captureFullMessagePng,
  captureVisiblePng,
  describeShotError,
  FullShotBlankError,
  FullShotTooLargeError,
  type FullShotOptions,
  type FullTextShotOptions
} from '@/utils/messageScreenshot'
import { buildTextShotPayload } from '@/utils/messageShotCanvas'

const pngFilters = (t: ComposerTranslation): FileFilter[] => [{ name: t('repeater.shot.pngFilter'), extensions: ['png'] }]

type MessageType = 'request' | 'response'
type ShotMode = 'visible' | 'full'

const messageOf = (error: unknown) => describeShotError(error)

export function useMessageScreenshot(
  getTarget: () => HTMLElement | null,
  type: MessageType,
  getFullOptions?: () => FullShotOptions | null
) {
  const { t } = useI18n()
  const capturing = ref(false)

  const stitchChunks = async (chunks: Uint8Array[]): Promise<Uint8Array> => {
    toast.info(t('repeater.shot.fullStitching'))
    return ipcApiService.stitchPngChunks(chunks)
  }

  const capture = async (mode: ShotMode): Promise<Uint8Array | null> => {
    if (mode === 'full') {
      const opts = getFullOptions?.()
      if (!opts) {
        toast.error(t('repeater.shot.areaNotFound'))
        return null
      }
      return captureFullMessagePng(opts, { stitch: stitchChunks })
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

  /** 文本完整长图优先走后端直出（绕开 WebView 尺寸限制，PNG 不进 IPC）；不可用时回落前端 canvas */
  const backendTextShot = (mode: ShotMode): FullTextShotOptions | null => {
    if (mode !== 'full') return null
    const opts = getFullOptions?.()
    if (!opts) {
      toast.error(t('repeater.shot.areaNotFound'))
      return null
    }
    return opts.kind === 'text' && ipcApiService.supportsTextShotRender() ? opts : null
  }

  const saveShot = async (mode: ShotMode) => {
    if (capturing.value) return
    capturing.value = true
    try {
      const textOpts = backendTextShot(mode)
      if (textOpts) {
        toast.info(t('repeater.shot.fullGenerating'))
        const path = await ipcApiService.saveFileDialog('', {
          defaultPath: buildExportFileName(`${type}-message-full`, 'png'),
          filters: pngFilters(t)
        })
        if (!path) return
        await ipcApiService.renderTextShotFile(path, buildTextShotPayload(textOpts))
        toast.success(t('repeater.shot.saved', { path }))
        return
      }
      if (mode === 'full') toast.info(t('repeater.shot.fullGenerating'))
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
    try {
      const textOpts = backendTextShot(mode)
      if (textOpts) {
        toast.info(t('repeater.shot.fullGenerating'))
        await ipcApiService.renderTextShotClipboard(buildTextShotPayload(textOpts))
        toast.success(t('repeater.shot.copied'))
        return
      }
      if (mode === 'full') toast.info(t('repeater.shot.fullGenerating'))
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
