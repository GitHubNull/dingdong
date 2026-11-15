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

type QueueItem = InterceptedRequestRaw & Record<string, unknown>

const headersOf = (value: unknown): Record<string, string> =>
  value && typeof value === 'object' ? { ...(value as Record<string, string>) } : {}

const buildOriginalResponse = (item: QueueItem): EditableResponseData => {
  const rawStatus = String(item.responseStatus ?? item.response_status ?? '')
  return {
    statusCode: Number(item.statusCode ?? item.status_code ?? 0),
    status: rawStatus.replace(/^\d{3}\s*/, ''),
    headers: headersOf(item.responseHeaders ?? item.response_headers),
    body: String(item.responseBody ?? item.response_body ?? '')
  }
}

/**
 * 拦截编辑器的数据装载、修改判定与差异文本。
 * 请求/响应表单对象保持 reactive，供子编辑器直接绑定。
 */
export function useInterceptEditor(getRequestId: () => string) {
  const { t } = useI18n()
  const originalData = ref<InterceptedRequestRaw | null>(null)
  const originalResponse = ref<EditableResponseData | null>(null)
  const activeTab = ref<'request' | 'response'>('request')
  const showDiff = ref(false)
  const isResponseEntry = ref(false)
  // 插件已将正文解码为明文展示时置 true，Forward 时需经 encode 链加密回去
  const bodyDecoded = ref(false)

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

  const headerKeys = ref<Record<string, string>>({})
  const responseHeaderKeys = ref<Record<string, string>>({})

  const requestHasModifications = computed(() => {
    if (!originalData.value) return false
    return modifiedData.method !== originalData.value.method ||
      modifiedData.url !== originalData.value.url ||
      modifiedData.body !== originalData.value.body ||
      JSON.stringify(modifiedData.headers) !== JSON.stringify(originalData.value.headers)
  })

  const responseHasModifications = computed(() => {
    const original = originalResponse.value
    if (!original) {
      return modifiedResponse.statusCode !== 200 ||
        modifiedResponse.status !== 'OK' ||
        Object.keys(modifiedResponse.headers).length > 0 ||
        modifiedResponse.body.length > 0
    }
    return Number(modifiedResponse.statusCode) !== original.statusCode ||
      modifiedResponse.status !== original.status ||
      modifiedResponse.body !== original.body ||
      JSON.stringify(modifiedResponse.headers) !== JSON.stringify(original.headers)
  })

  const hasModifications = computed(() =>
    isResponseEntry.value ? responseHasModifications.value : requestHasModifications.value
  )

  const tabs = computed(() => isResponseEntry.value
    ? [{ key: 'response' as const, label: t('proxy.intercept.editor.tabResponse') }]
    : [
        { key: 'request' as const, label: t('proxy.intercept.editor.tabRequest') },
        { key: 'response' as const, label: t('proxy.intercept.editor.tabResponse') }
      ]
  )

  const loadOriginalData = async () => {
    try {
      const queue = await ipcApiService.getInterceptQueue()
      const interceptedRequest = queue.find(
        item => String(item.id) === String(getRequestId())
      ) as QueueItem | undefined

      if (!interceptedRequest) {
        throw new Error(t('proxy.intercept.editor.notFound', { id: getRequestId() }))
      }

      isResponseEntry.value = interceptedRequest.kind === 'response'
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
        is_modified: interceptedRequest.is_modified || interceptedRequest.intercepted || false,
        kind: interceptedRequest.kind
      }

      Object.assign(modifiedData, {
        method: originalData.value.method,
        url: originalData.value.url,
        headers: { ...originalData.value.headers },
        body: originalData.value.body
      })
      headerKeys.value = Object.fromEntries(
        Object.keys(originalData.value.headers).map(key => [key, key])
      )

      if (isResponseEntry.value) {
        const response = buildOriginalResponse(interceptedRequest)
        originalResponse.value = response
        Object.assign(modifiedResponse, {
          statusCode: response.statusCode,
          status: response.status,
          headers: { ...response.headers },
          body: response.body
        })
        responseHeaderKeys.value = Object.fromEntries(
          Object.keys(response.headers).map(key => [key, key])
        )
        activeTab.value = 'response'
      }
    } catch (error) {
      console.error('Failed to load intercepted request:', error)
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

    const original = originalResponse.value
    if (!original) return
    Object.assign(modifiedResponse, {
      statusCode: original.statusCode,
      status: original.status,
      headers: { ...original.headers },
      body: original.body
    })
    responseHeaderKeys.value = Object.fromEntries(
      Object.keys(original.headers).map(key => [key, key])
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

    if (isResponseEntry.value && originalResponse.value) {
      const original = originalResponse.value
      return `${t('proxy.intercept.editor.originalLabel')}
${original.statusCode} ${original.status}
${Object.entries(original.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${original.body}

${t('proxy.intercept.editor.modifiedLabel')}
${modifiedResponse.statusCode} ${modifiedResponse.status}
${Object.entries(modifiedResponse.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${modifiedResponse.body}`
    }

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
    originalResponse,
    activeTab,
    showDiff,
    modifiedData,
    modifiedResponse,
    headerKeys,
    responseHeaderKeys,
    hasModifications,
    responseHasModifications,
    isResponseEntry,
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
