/** 流水线试算结果报文查看器接线：结果报文重组、复制/下载、PNG 截图服务。 */

import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { createViewerScreenshotServices } from '@/components/repeater/composables/viewerScreenshotServices'
import type { PipelineTestRunResult } from '@/services/api/pipelineTypes'

/** 结果还原为完整报文（状态行/请求行 + 头 + 体），供报文查看器渲染。 */
export function buildResultMessage(result: PipelineTestRunResult, body: string): string {
  const startLine =
    result.direction === 'request'
      ? `${result.method} ${result.url} HTTP/1.1`
      : `HTTP/1.1 ${result.statusCode}`
  const headers = Object.entries(result.headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\r\n')
  return `${startLine}\r\n${headers}\r\n\r\n${body}`
}

export function useTestRunViewer() {
  const { copyText, downloadText } = useMessageTransfer()

  const screenshotServices = createViewerScreenshotServices()

  function onViewerExport(format: string, payload: { kind: string; content: string }): void {
    if (format === 'copy') {
      void copyText(payload.content)
      return
    }
    if (format === 'download') {
      void downloadText({ content: payload.content, filename: `pipeline-test-${payload.kind}.txt` })
    }
  }

  return { screenshotServices, onViewerExport }
}
