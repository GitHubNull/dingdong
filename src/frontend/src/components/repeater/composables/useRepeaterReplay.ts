/**
 * 重放器发送流程（拆出控制 RepeaterContentPanel script 行数）：
 * 调用重放命令、流式响应启动、响应解码与本地阻止/普通错误分支。
 */

import { i18n } from '@/i18n'
import type { Ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { decodeResponseBody } from '@/utils/encoding'

export function useRepeaterReplay(options: {
  getRequest: () => RequestItem | null | undefined
  isReplaying: Ref<boolean>
  currentResponse: Ref<RequestItem | null>
  startStream: (streamId: string) => void
  clearBlockedNotice: () => void
  handleReplayError: (error: unknown) => boolean
  emitCompleted: (result: any) => void
}) {
  const handleSendRequest = async () => {
    const request = options.getRequest()
    if (!request || options.isReplaying.value) return

    options.isReplaying.value = true
    options.clearBlockedNotice()
    try {
      const replayConfig = {
        timeout: 30000,
        followRedirects: true,
        validateCertificates: false
      }
      const result = await ipcApiService.replayRequestWithConfig(request, replayConfig)

      // 流式响应：命令仅返回响应头，正文经事件增量推送（见 handleStreamChunk）
      if (result && result.streaming) {
        options.startStream(String(result.streamId))
        options.currentResponse.value = {
          ...request,
          statusCode: result.statusCode || 0,
          responseHeaders: result.headers || {},
          responseBody: ''
        }
        options.emitCompleted(result)
        return
      }

      if (result && result.response) {
        const responseHeaders = result.response.headers || {}
        const contentType = responseHeaders['content-type'] || responseHeaders['Content-Type'] || ''
        const rawBody = result.response.body || result.response.data || ''
        options.currentResponse.value = {
          ...request,
          statusCode: result.response.statusCode || result.response.status,
          responseHeaders,
          responseBody: decodeResponseBody(rawBody, contentType)
        }
      }

      options.emitCompleted(result)
    } catch (error) {
      console.error('发送请求失败:', error)
      if (options.handleReplayError(error)) {
        // 绑定本地阻止：明确提示未发出网络请求，绝不伪造服务端响应/写入正常历史。
        options.currentResponse.value = null
        return
      }
      options.currentResponse.value = {
        ...request,
        statusCode: 0,
        responseHeaders: {},
        responseBody: i18n.global.t('repeater.sendErr', {
          msg: error instanceof Error ? error.message : String(error)
        })
      }
    } finally {
      options.isReplaying.value = false
    }
  }

  return { handleSendRequest }
}
