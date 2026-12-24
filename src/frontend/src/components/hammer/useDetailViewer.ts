/**
 * 并发测试详情弹窗的报文查看器接线：复制/下载走应用侧（自动带时间戳），
 * PNG 四种格式由库内置截图+标注经 screenshotServices 接管。
 */

import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { createViewerScreenshotServices } from '@/components/repeater/composables/viewerScreenshotServices'

export function useDetailViewer() {
  const { copyText, downloadText } = useMessageTransfer()

  const screenshotServices = createViewerScreenshotServices()

  function onViewerExport(format: string, payload: { kind: string; content: string }): void {
    if (format === 'copy') {
      void copyText(payload.content)
      return
    }
    if (format === 'download') {
      void downloadText({ content: payload.content, filename: `hammer-${payload.kind}.txt` })
    }
  }

  return { screenshotServices, onViewerExport }
}
