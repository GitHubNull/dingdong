import { onMounted, onUnmounted, type Ref } from 'vue'
import { base64ToBytes } from '@/utils/encoding'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { RequestItem } from '@/services/api'

/**
 * 流式重放（Burp Repeater 语义）：命令返回响应头后，正文经
 * replay:streamChunk/streamEnd 事件增量追加到响应面板。
 */
export function useReplayStream(
  currentResponse: Ref<RequestItem | null>,
  setReplaying: (value: boolean) => void
) {
  let activeStreamId: string | null = null
  let decoder: TextDecoder | null = null

  function start(streamId: string): void {
    activeStreamId = streamId
    decoder = new TextDecoder()
  }

  function cancel(): void {
    activeStreamId = null
    decoder = null
  }

  function handleChunk(payload: { streamId: string; data: string }): void {
    if (!activeStreamId || payload.streamId !== activeStreamId) return
    const bytes = base64ToBytes(payload.data)
    if (!bytes || !decoder || !currentResponse.value) return
    currentResponse.value.responseBody += decoder.decode(bytes, { stream: true })
  }

  function handleEnd(payload: { streamId: string }): void {
    if (!activeStreamId || payload.streamId !== activeStreamId) return
    if (currentResponse.value && decoder) {
      currentResponse.value.responseBody += decoder.decode()
    }
    cancel()
    setReplaying(false)
  }

  onMounted(() => {
    ipcApiService.onReplayStreamChunk(handleChunk)
    ipcApiService.onReplayStreamEnd(handleEnd)
  })

  onUnmounted(() => {
    cancel()
    ipcApiService.offEvent('replayStreamChunk', handleChunk)
    ipcApiService.offEvent('replayStreamEnd', handleEnd)
  })

  return { start, cancel }
}
