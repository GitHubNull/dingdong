import { ipcApiService } from '@/services/api/ipcApiService'
import type { EditableRequestData, EditableResponseData } from './useInterceptEditor'

interface UseInterceptEditorActionsOptions {
  getRequestId: () => string
  modifiedData: EditableRequestData
  modifiedResponse: EditableResponseData
  /** 当前条目是否为响应条目：只提交响应修改，不触发请求 encode */
  isResponseEntry?: () => boolean
  /** 响应编辑区相对原始响应是否发生修改 */
  hasResponseModifications?: () => boolean
  /** 正文来自插件解码视图且被编辑过时返回 true，Forward 前需经 encode 链加密 */
  shouldEncodeBody?: () => boolean
  onForward: (id: string, action: 'forward' | 'forward_modified' | 'drop') => void
}

/** 保存/转发/丢弃动作，保持原有 API 调用顺序与事件语义。 */
export function useInterceptEditorActions(options: UseInterceptEditorActionsOptions) {
  const {
    getRequestId,
    modifiedData,
    modifiedResponse,
    isResponseEntry,
    hasResponseModifications,
    onForward,
    shouldEncodeBody
  } = options

  const responsePayload = () => {
    const statusCode = Number(modifiedResponse.statusCode)
    return {
      ...(Number.isFinite(statusCode) ? { statusCode } : {}),
      status: modifiedResponse.status,
      headers: { ...modifiedResponse.headers },
      body: modifiedResponse.body
    }
  }

  const saveModifications = async () => {
    try {
      const payload = isResponseEntry?.()
        ? { modified_response: responsePayload() }
        : modifiedData
      await ipcApiService.modifyInterceptedRequest(getRequestId(), payload)
    } catch (error) {
      console.error('Failed to save modifications:', error)
    }
  }

  const forwardOriginal = async () => {
    try {
      await ipcApiService.forwardInterceptedRequest(getRequestId())
      onForward(getRequestId(), 'forward')
    } catch (error) {
      console.error('Failed to forward original request:', error)
    }
  }

  const forwardModified = async () => {
    try {
      const responseOnly = isResponseEntry?.() === true
      const payload: Record<string, unknown> = responseOnly
        ? { action: 'forward_modified', modified_response: responsePayload() }
        : { action: 'forward_modified', modified_request: modifiedData }
      // 请求条目里的响应编辑区默认是 200/OK 空响应；未编辑时不能覆盖上游真实响应
      if (!responseOnly && hasResponseModifications?.()) {
        payload.modified_response = responsePayload()
      }
      await ipcApiService.modifyInterceptedRequest(getRequestId(), payload)
      await ipcApiService.forwardInterceptedRequest(
        getRequestId(),
        !responseOnly && shouldEncodeBody?.() ? true : undefined
      )
      onForward(getRequestId(), 'forward_modified')
    } catch (error) {
      console.error('Failed to forward modified request:', error)
    }
  }

  const dropRequest = async () => {
    try {
      await ipcApiService.dropInterceptedRequest(getRequestId())
      onForward(getRequestId(), 'drop')
    } catch (error) {
      console.error('Failed to drop request:', error)
    }
  }

  return {
    saveModifications,
    forwardOriginal,
    forwardModified,
    dropRequest
  }
}
