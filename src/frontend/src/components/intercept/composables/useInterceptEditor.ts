import { computed, onMounted, reactive, ref } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { InterceptedRequestRaw } from '@/services/api'
import { decodeResponseBody } from '@/utils/encoding'
import { useI18n } from 'vue-i18n'

export interface EditableRequestData {
  method: string
  url: string
  headers: Record<string, string>
  body: string
}

export interface EditableResponseData {
  statusCode: number
  status: string
  headers: Record<string, string>
  body: string
}

/**
 * 拦截编辑器的数据装载、修改判定与差异文本。
 * 请求/响应表单对象保持 reactive，供子编辑器直接绑定。
 */
export function useInterceptEditor(getRequestId: () => string) {
  const { t } = useI18n()
  const originalData = ref<InterceptedRequestRaw | null>(null)
  const activeTab = ref<'request' | 'response'>('request')
  const showDiff = ref(false)
  // 插件已将正文解码为明文展示时置 true，Forward 时需经 encode 链加密回去
  const bodyDecoded = ref(false)

  // 编辑器本地编辑数据结构（字段必填，便于表单绑定）
  const modifiedData = reactive<EditableRequestData>({
    method: 'GET',
    url: '',
    headers: {},
    body: ''
  })

  const modifiedResponse = reactive<EditableResponseData>({
    statusCode: 200,
    status: 'OK',
    headers: {},
    body: ''
  })

  // Header editing helpers
  const headerKeys = ref<Record<string, string>>({})
  const responseHeaderKeys = ref<Record<string, string>>({})

  const hasModifications = computed(() => {
    if (!originalData.value) return false

    return modifiedData.method !== originalData.value.method ||
           modifiedData.url !== originalData.value.url ||
           modifiedData.body !== originalData.value.body ||
           JSON.stringify(modifiedData.headers) !== JSON.stringify(originalData.value.headers)
  })

  const tabs = computed(() => [
    { key: 'request' as const, label: t('proxy.intercept.editor.tabRequest') },
    { key: 'response' as const, label: t('proxy.intercept.editor.tabResponse') }
  ])

  const loadOriginalData = async () => {
    try {
      // 从拦截队列中获取被拦截请求的原始数据
      const queue = await ipcApiService.getInterceptQueue()
      const interceptedRequest = queue.find(item => String(item.id) === String(getRequestId()))

      if (!interceptedRequest) {
        throw new Error(t('proxy.intercept.editor.notFound', { id: getRequestId() }))
      }

      const decodedBody =
        interceptedRequest.bodyDecoded && typeof interceptedRequest.decodedBodyBase64 === 'string'
          ? decodeResponseBody(interceptedRequest.decodedBodyBase64, '')
          : null
      bodyDecoded.value = decodedBody !== null

      originalData.value = {
        id: String(interceptedRequest.id),
        timestamp: String(interceptedRequest.timestamp || new Date().toISOString()),
        method: interceptedRequest.method,
        url: interceptedRequest.url,
        headers: interceptedRequest.headers || {},
        body: decodedBody ?? (typeof interceptedRequest.body === 'string' ? interceptedRequest.body : ''),
        is_modified: interceptedRequest.intercepted || false
      }

      // Initialize modified data with original values
      Object.assign(modifiedData, {
        method: originalData.value.method,
        url: originalData.value.url,
        headers: { ...originalData.value.headers },
        body: originalData.value.body
      })

      // Initialize header keys for editing
      headerKeys.value = Object.fromEntries(
        Object.keys(originalData.value.headers).map(key => [key, key])
      )

    } catch (error) {
      console.error('Failed to load intercepted request:', error)
      // Show user-friendly error message
      // You could emit an error event here for the parent component to handle
    }
  }

  const resetToOriginal = () => {
    if (!originalData.value) return

    Object.assign(modifiedData, {
      method: originalData.value.method,
      url: originalData.value.url,
      headers: { ...originalData.value.headers },
      body: originalData.value.body
    })

    headerKeys.value = Object.fromEntries(
      Object.keys(originalData.value.headers).map(key => [key, key])
    )
  }

  const toggleDiffMode = () => {
    showDiff.value = !showDiff.value
  }

  const updateRequestMethod = (value: string) => {
    modifiedData.method = value
  }

  const updateRequestUrl = (value: string) => {
    modifiedData.url = value
  }

  const updateRequestBody = (value: string) => {
    modifiedData.body = value
  }

  const updateResponseStatusCode = (value: number | string) => {
    modifiedResponse.statusCode = value as number
  }

  const updateResponseStatus = (value: string) => {
    modifiedResponse.status = value
  }

  const updateResponseBody = (value: string) => {
    modifiedResponse.body = value
  }

  const generateDiffText = () => {
    if (!originalData.value) return ''

    return `${t('proxy.intercept.editor.originalLabel')}
${originalData.value.method} ${originalData.value.url}
${Object.entries(originalData.value.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${originalData.value.body}

${t('proxy.intercept.editor.modifiedLabel')}
${modifiedData.method} ${modifiedData.url}
${Object.entries(modifiedData.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${modifiedData.body}`
  }

  onMounted(() => {
    loadOriginalData()
  })

  return {
    originalData,
    activeTab,
    showDiff,
    modifiedData,
    modifiedResponse,
    headerKeys,
    responseHeaderKeys,
    hasModifications,
    bodyDecoded,
    tabs,
    resetToOriginal,
    toggleDiffMode,
    updateRequestMethod,
    updateRequestUrl,
    updateRequestBody,
    updateResponseStatusCode,
    updateResponseStatus,
    updateResponseBody,
    generateDiffText
  }
}
