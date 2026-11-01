import { ipcApiService } from '@/services/api/ipcApiService'
import type { EditableRequestData, EditableResponseData } from './useInterceptEditor'

interface UseInterceptEditorActionsOptions {
  getRequestId: () => string
  modifiedData: EditableRequestData
  modifiedResponse: EditableResponseData
  /** 正文来自插件解码视图且被编辑过时返回 true，Forward 前需经 encode 链加密 */
  shouldEncodeBody?: () => boolean
  onForward: (id: string, action: 'forward' | 'forward_modified' | 'drop') => void
}

/** 保存/转发/丢弃动作，保持原有 API 调用顺序与事件语义。 */
export function useInterceptEditorActions(options: UseInterceptEditorActionsOptions) {
  const { getRequestId, modifiedData, modifiedResponse, onForward, shouldEncodeBody } = options

  const saveModifications = async () => {
    try {
      // Call API to save modifications
      await ipcApiService.modifyInterceptedRequest(getRequestId(), modifiedData)
      console.log('Modifications saved successfully')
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

  const hasResponseChanges = () =>
    modifiedResponse.statusCode !== 200 ||
    modifiedResponse.status !== 'OK' ||
    Object.keys(modifiedResponse.headers).length > 0 ||
    modifiedResponse.body.length > 0

  const forwardModified = async () => {
    try {
      const payload: Record<string, unknown> = {
        action: 'forward_modified',
        modified_request: modifiedData
      }
      // 响应编辑区默认是 200/OK 空响应；未编辑时不能覆盖上游真实响应
      if (hasResponseChanges()) {
        payload.modified_response = modifiedResponse
      }
      await ipcApiService.modifyInterceptedRequest(getRequestId(), payload)
      await ipcApiService.forwardInterceptedRequest(
        getRequestId(),
        shouldEncodeBody?.() ? true : undefined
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
