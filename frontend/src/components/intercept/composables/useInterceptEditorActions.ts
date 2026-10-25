import { ipcApiService } from '@/services/api/ipcApiService'
import type { EditableRequestData, EditableResponseData } from './useInterceptEditor'

interface UseInterceptEditorActionsOptions {
  getRequestId: () => string
  modifiedData: EditableRequestData
  modifiedResponse: EditableResponseData
  onForward: (id: string, action: 'forward' | 'forward_modified' | 'drop') => void
}

/** 保存/转发/丢弃动作，保持原有 API 调用顺序与事件语义。 */
export function useInterceptEditorActions(options: UseInterceptEditorActionsOptions) {
  const { getRequestId, modifiedData, modifiedResponse, onForward } = options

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

  const forwardModified = async () => {
    try {
      await ipcApiService.modifyInterceptedRequest(getRequestId(), {
        action: 'forward_modified',
        modified_request: modifiedData,
        modified_response: modifiedResponse
      })
      await ipcApiService.forwardInterceptedRequest(getRequestId())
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
