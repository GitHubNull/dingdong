import type { Ref } from 'vue'
import type { EditableRequestData, EditableResponseData } from './useInterceptEditor'

interface UseInterceptHeaderEditingOptions {
  modifiedData: EditableRequestData
  modifiedResponse: EditableResponseData
  headerKeys: Ref<Record<string, string>>
  responseHeaderKeys: Ref<Record<string, string>>
}

/**
 * 请求/响应头的增删改。编辑器子组件只发出操作事件，
 * 实际状态变更集中在这里，避免子组件直接修改 props。
 */
export function useInterceptHeaderEditing(options: UseInterceptHeaderEditingOptions) {
  const { modifiedData, modifiedResponse, headerKeys, responseHeaderKeys } = options

  const addRequestHeader = () => {
    const newKey = `Header-${Object.keys(modifiedData.headers).length + 1}`
    modifiedData.headers[newKey] = ''
    headerKeys.value[newKey] = newKey
  }

  const removeRequestHeader = (key: string) => {
    delete modifiedData.headers[key]
    delete headerKeys.value[key]
  }

  const renameRequestHeader = (oldKey: string, newKey: string) => {
    if (!newKey || oldKey === newKey) return

    const value = modifiedData.headers[oldKey]
    delete modifiedData.headers[oldKey]
    delete headerKeys.value[oldKey]

    modifiedData.headers[newKey] = value
    headerKeys.value[newKey] = newKey
  }

  const setRequestHeaderValue = (key: string, value: string) => {
    modifiedData.headers[key] = value
  }

  const setRequestHeaderKeyDraft = (key: string, value: string) => {
    headerKeys.value[key] = value
  }

  const addResponseHeader = () => {
    const newKey = `Header-${Object.keys(modifiedResponse.headers).length + 1}`
    modifiedResponse.headers[newKey] = ''
    responseHeaderKeys.value[newKey] = newKey
  }

  const removeResponseHeader = (key: string) => {
    delete modifiedResponse.headers[key]
    delete responseHeaderKeys.value[key]
  }

  const renameResponseHeader = (oldKey: string, newKey: string) => {
    if (!newKey || oldKey === newKey) return

    const value = modifiedResponse.headers[oldKey]
    delete modifiedResponse.headers[oldKey]
    delete responseHeaderKeys.value[oldKey]

    modifiedResponse.headers[newKey] = value
    responseHeaderKeys.value[newKey] = newKey
  }

  const setResponseHeaderValue = (key: string, value: string) => {
    modifiedResponse.headers[key] = value
  }

  const setResponseHeaderKeyDraft = (key: string, value: string) => {
    responseHeaderKeys.value[key] = value
  }

  return {
    addRequestHeader,
    removeRequestHeader,
    renameRequestHeader,
    setRequestHeaderValue,
    setRequestHeaderKeyDraft,
    addResponseHeader,
    removeResponseHeader,
    renameResponseHeader,
    setResponseHeaderValue,
    setResponseHeaderKeyDraft
  }
}
