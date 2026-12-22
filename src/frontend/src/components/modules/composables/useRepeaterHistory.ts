import { i18n } from '@/i18n'
import { reactive, ref, type Ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { getReplayOriginalRequestId } from '@/components/repeater/composables/replayHistoryUtils'
import { decodeResponseBody } from '@/utils/encoding'
import { hostWithTarget } from '@/utils/requestTarget'

interface UseRepeaterHistoryOptions {
  replayHistory: Ref<any[]>
  selectedHistoryId: Ref<string | number | null>
  selectedRepeaterRequest: Ref<RequestItem | null>
  selectedRepeaterResponse: Ref<any | null>
  originalRequests: Ref<RequestItem[]>
  saveRepeaterData: () => void
}

const formatTime = (timestamp: Date | string) => {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return '-'

  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 24 * 60 * 60 * 1000) {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    const seconds = String(date.getSeconds()).padStart(2, '0')
    return `${hours}:${minutes}:${seconds}`
  }

  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}`
}

/** 重放历史记录的增删、清空、对比弹窗与重放完成记录。 */
export function useRepeaterHistory(options: UseRepeaterHistoryOptions) {
  const {
    replayHistory,
    selectedHistoryId,
    selectedRepeaterRequest,
    selectedRepeaterResponse,
    originalRequests,
    saveRepeaterData
  } = options

  const t = i18n.global.t

  const showDiffDialog = ref(false)
  const diffData = reactive({
    originalText: '',
    modifiedText: '',
    originalLabel: t('repeater.history.originalLabel'),
    modifiedLabel: t('repeater.history.modifiedLabel')
  })

  const handleCompare = async (item: any) => {
    console.log('重放器模块 - 对比差异:', item)

    // 获取原始响应和重放响应
    let originalResponse = ''
    let modifiedResponse = ''

    const originalId = getReplayOriginalRequestId(item)
    if (originalId) {
      const localOriginalRequest = originalRequests.value.find(req => String(req.id) === originalId)
      if (localOriginalRequest && localOriginalRequest.responseBody) {
        originalResponse = typeof localOriginalRequest.responseBody === 'string'
          ? localOriginalRequest.responseBody
          : JSON.stringify(localOriginalRequest.responseBody, null, 2)
      }
    }

    if (item.response && item.response.body) {
      const headers = item.response.headers || {}
      const contentType = headers['content-type'] || headers['Content-Type'] || ''
      modifiedResponse = typeof item.response.body === 'string'
        ? decodeResponseBody(item.response.body, contentType)
        : JSON.stringify(item.response.body, null, 2)
    }

    diffData.originalText = originalResponse || t('repeater.history.noOriginal')
    diffData.modifiedText = modifiedResponse || t('repeater.history.noModified')
    diffData.originalLabel = `${t('repeater.history.originalLabel')} (${item.method || 'GET'} ${item.url || ''})`
    diffData.modifiedLabel = `${t('repeater.history.modifiedLabel')} (${formatTime(item.replayTime)})`

    showDiffDialog.value = true
  }

  const handleDeleteHistory = async (item: any) => {
    console.log('重放器模块 - 删除历史记录:', item)

    const index = replayHistory.value.findIndex(record => record.id === item.id)
    if (index > -1) {
      replayHistory.value.splice(index, 1)
    }

    saveRepeaterData()
  }

  const handleReplayCompleted = (result: any) => {
    console.log('重放器模块 - 重放完成:', result)

    const backendId = result?.record?.id
    // 本地历史始终关联重放条目 id（前端唯一 id）；后端 record 里的数字 id 指向原始流量请求
    const originalRequestId = selectedRepeaterRequest.value?.id ?? result?.record?.original_request_id
    const historyRecord = {
      id: backendId ? String(backendId) : Date.now().toString(),
      backendId,
      seq: result?.record?.seq,
      original_request_id: originalRequestId,
      originalRequestId: originalRequestId ? String(originalRequestId) : null,
      originalRequest: selectedRepeaterRequest.value,
      replayTime: new Date().toISOString(),
      request: selectedRepeaterRequest.value,
      method: selectedRepeaterRequest.value?.method || 'GET',
      url: selectedRepeaterRequest.value ? hostWithTarget(selectedRepeaterRequest.value) : '',
      statusCode: result?.response?.statusCode || result?.response?.status || 0,
      responseTime: result?.responseTime || 0,
      duration: result?.responseTime || 0,
      success: result?.success !== false,
      error: result?.error || null,
      errorMessage: result?.record?.error_message ?? result?.errorMessage ?? (typeof result?.error === 'string' ? result.error : ''),
      responseSize: Number(result?.record?.response_size ?? result?.responseSize ?? 0) || 0,
      response: result?.response || null
    }

    replayHistory.value.unshift(historyRecord)
    selectedHistoryId.value = historyRecord.id
    saveRepeaterData()
  }

  const clearHistory = () => {
    if (!confirm(t('repeater.history.confirmClear'))) return

    replayHistory.value = []
    selectedHistoryId.value = null
    selectedRepeaterResponse.value = null
    saveRepeaterData()
  }

  return {
    showDiffDialog,
    diffData,
    handleCompare,
    handleDeleteHistory,
    handleReplayCompleted,
    clearHistory
  }
}
