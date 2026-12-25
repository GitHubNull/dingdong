import { computed, getCurrentInstance, onUnmounted, ref } from 'vue'
import { formatTimeOnly } from '@/stores/datetimeFormat'
import { apiService, countEnabledRules, defaultInterceptConfig, type InterceptConfig } from '@/services/api'
import { useLogger } from '@/utils/logger'
import { SCOPED_SETTINGS_CHANGED_EVENT } from '@/utils/settingsEvents'
import { i18n } from '@/i18n'
import { methodHighlightEnabled, statusCodeHighlightEnabled } from '@/stores/syntaxHighlight'
import { interceptViewStore } from '@/stores/interceptView'
import { normalizeInterceptConfig } from './interceptConfigMapper'

export type InterceptEntryKind = 'http' | 'websocket' | 'response'

export interface InterceptedRequest {
  id: string
  method: string
  url: string
  timestamp: Date
  headers: Record<string, string>
  body?: string
  requestBody?: string
  is_modified?: boolean
  kind?: InterceptEntryKind
  direction?: string
  frameType?: string
  sessionId?: number
  frameId?: number
  statusCode?: number
  responseStatus?: string
  responseHeaders?: Record<string, string>
  responseBody?: string
  responseContentType?: string
  responseLength?: number
  bodyDecoded?: boolean
  decodedBodyBase64?: string
}

/** 拦截开关、队列、配置与转发/丢弃动作。 */
export function useInterceptQueue() {
  const logger = useLogger()

  const interceptEnabled = ref(false)
  const selectedRequestId = interceptViewStore.selectedRequestId
  const showRulesModal = ref(false)
  const rulesSaveError = ref('')
  const interceptConfig = ref<InterceptConfig>(defaultInterceptConfig())
  const interceptQueue = ref<InterceptedRequest[]>([])

  const rulesCount = computed(() => countEnabledRules(interceptConfig.value))

  const selectedRequest = computed(
    () => interceptQueue.value.find(req => req.id === selectedRequestId.value) || null
  )

  const toggleIntercept = async () => {
    const newEnabled = !interceptEnabled.value
    try {
      await apiService.toggleIntercept(newEnabled)
      interceptEnabled.value = newEnabled
      logger.info(i18n.global.t('proxy.intercept.log.toggled'), { enabled: newEnabled })
    } catch (error) {
      logger.error('Failed to toggle intercept', { error: messageOf(error) })
    }
  }

  const selectRequest = (request: InterceptedRequest) => {
    selectedRequestId.value = request.id
  }

  const isWsEntry = (request: InterceptedRequest): boolean => request.kind === 'websocket'
  const isResponseEntry = (request: InterceptedRequest): boolean => request.kind === 'response'

  const removeFromQueue = (requestId: string) => {
    const index = interceptQueue.value.findIndex(req => req.id === requestId)
    if (index > -1) interceptQueue.value.splice(index, 1)
    if (selectedRequestId.value === requestId) selectedRequestId.value = null
  }

  const forwardRequest = async (requestId: string) => {
    try {
      await apiService.forwardInterceptedRequest(requestId)
      removeFromQueue(requestId)
      logger.info(i18n.global.t('proxy.intercept.log.forwarded'), { requestId })
    } catch (error) {
      logger.error('Failed to forward request', { error: messageOf(error) })
    }
  }

  const dropRequest = async (requestId: string) => {
    try {
      await apiService.dropInterceptedRequest(requestId)
      removeFromQueue(requestId)
      logger.info(i18n.global.t('proxy.intercept.log.dropped'), { requestId })
    } catch (error) {
      logger.error('Failed to drop request', { error: messageOf(error) })
    }
  }

  const forwardAll = async () => {
    try {
      await apiService.forwardAllInterceptedRequests()
      interceptQueue.value = []
      selectedRequestId.value = null
      logger.info(i18n.global.t('proxy.intercept.log.forwardedAll'))
    } catch (error) {
      logger.error('Failed to forward all requests', { error: messageOf(error) })
    }
  }

  const dropAll = async () => {
    try {
      await apiService.dropAllInterceptedRequests()
      interceptQueue.value = []
      selectedRequestId.value = null
      logger.info(i18n.global.t('proxy.intercept.log.droppedAll'))
    } catch (error) {
      logger.error('Failed to drop all requests', { error: messageOf(error) })
    }
  }

  const loadInterceptConfig = async () => {
    try {
      interceptConfig.value = normalizeInterceptConfig(await apiService.getInterceptConfig())
    } catch (error) {
      logger.warn('Failed to load intercept config', { error: messageOf(error) })
    }
  }

  const handleRulesSave = async (config: InterceptConfig): Promise<boolean> => {
    try {
      rulesSaveError.value = ''
      interceptConfig.value = normalizeInterceptConfig(await apiService.setInterceptConfig(config))
      showRulesModal.value = false
      logger.info(i18n.global.t('proxy.intercept.log.rulesSaved'))
      return true
    } catch (error) {
      rulesSaveError.value = messageOf(error)
      logger.error('Failed to save intercept config', { error: rulesSaveError.value })
      return false
    }
  }

  const openRulesModal = () => {
    rulesSaveError.value = ''
    showRulesModal.value = true
  }

  const forwardSelected = () => {
    if (selectedRequestId.value) forwardRequest(selectedRequestId.value)
  }

  const dropSelected = () => {
    if (selectedRequestId.value) dropRequest(selectedRequestId.value)
  }

  const getMethodClass = (method: string): string => {
    if (!methodHighlightEnabled.value) return 'method-default'
    const classes: Record<string, string> = {
      GET: 'method-get',
      POST: 'method-post',
      PUT: 'method-put',
      DELETE: 'method-delete',
      PATCH: 'method-patch',
      HEAD: 'method-head',
      OPTIONS: 'method-options',
      WS: 'method-ws'
    }
    return classes[method] || 'method-default'
  }

  const getStatusClass = (statusCode?: number): string => {
    if (!statusCodeHighlightEnabled.value || !statusCode) return 'status-unknown'
    if (statusCode < 300) return 'status-2xx'
    if (statusCode < 400) return 'status-3xx'
    if (statusCode < 500) return 'status-4xx'
    return 'status-5xx'
  }

  const formatTime = (timestamp: Date): string => formatTimeOnly(timestamp)

  const mapQueueItem = (item: any): InterceptedRequest => ({
    id: String(item.id),
    method: item.method,
    url: item.url,
    timestamp: new Date(item.timestamp),
    headers: item.headers || {},
    body: item.requestBody ?? item.body,
    requestBody: item.requestBody ?? item.body,
    is_modified: item.is_modified,
    kind: item.kind === 'websocket' || item.kind === 'response' ? item.kind : 'http',
    direction: item.direction,
    frameType: item.frame_type ?? item.frameType,
    sessionId: item.session_id ?? item.sessionId,
    frameId: item.frame_id ?? item.frameId,
    statusCode: item.statusCode ?? item.status_code,
    responseStatus: item.response_status ?? item.responseStatus,
    responseHeaders: item.response_headers ?? item.responseHeaders ?? {},
    responseBody: item.response_body ?? item.responseBody ?? '',
    responseContentType: item.response_content_type ?? item.responseContentType,
    responseLength: item.responseLength ?? item.response_length,
    bodyDecoded: item.bodyDecoded ?? item.body_decoded,
    decodedBodyBase64: item.decodedBodyBase64 ?? item.decoded_body_base64
  })

  const handleQueueUpdated = (queue: any[]) => {
    interceptQueue.value = Array.isArray(queue) ? queue.map(mapQueueItem) : []
    if (selectedRequestId.value && !interceptQueue.value.some(item => item.id === selectedRequestId.value)) {
      selectedRequestId.value = null
    }
  }

  const handleStatusChanged = (status: any) => {
    interceptEnabled.value = !!status?.enabled
  }

  const loadInterceptState = async () => {
    try {
      apiService.onInterceptQueueUpdated(handleQueueUpdated)
      apiService.onInterceptStatusChanged(handleStatusChanged)
      const [status, queue] = await Promise.all([
        apiService.getInterceptStatus(),
        apiService.getInterceptQueue()
      ])
      interceptEnabled.value = status.enabled
      handleQueueUpdated(queue)
      await loadInterceptConfig()
      logger.info(i18n.global.t('proxy.intercept.log.initDone'))
    } catch (error) {
      logger.error('Failed to initialize intercept panel', { error: messageOf(error) })
    }
  }

  const handleScopedSettingsChanged = (event: Event): void => {
    if ((event as CustomEvent).detail === 'intercept') void loadInterceptConfig()
  }

  if (getCurrentInstance()) {
    window.addEventListener(SCOPED_SETTINGS_CHANGED_EVENT, handleScopedSettingsChanged)
    onUnmounted(() => {
      window.removeEventListener(SCOPED_SETTINGS_CHANGED_EVENT, handleScopedSettingsChanged)
      apiService.offEvent('interceptQueueUpdated', handleQueueUpdated)
      apiService.offEvent('interceptStatusChanged', handleStatusChanged)
    })
  }

  return {
    interceptEnabled,
    selectedRequestId,
    showRulesModal,
    interceptConfig,
    rulesCount,
    rulesSaveError,
    interceptQueue,
    selectedRequest,
    toggleIntercept,
    selectRequest,
    isWsEntry,
    isResponseEntry,
    removeFromQueue,
    forwardRequest,
    dropRequest,
    forwardAll,
    dropAll,
    handleRulesSave,
    openRulesModal,
    forwardSelected,
    dropSelected,
    getMethodClass,
    getStatusClass,
    formatTime,
    loadInterceptState,
    loadInterceptConfig
  }
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
