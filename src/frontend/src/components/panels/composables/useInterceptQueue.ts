import { computed, getCurrentInstance, onMounted, onUnmounted, reactive, ref } from 'vue'
import { apiService } from '@/services/api'
import { useLogger } from '@/utils/logger'
import { i18n } from '@/i18n'
import {
  fromBackendRule,
  toBackendRule,
  type BackendInterceptRule,
  type InterceptRule
} from './interceptRuleMapper'

export type { InterceptRule } from './interceptRuleMapper'

export interface GlobalSettings {
  interceptEnabled: boolean
  autoForward: boolean
  maxQueueSize: number
}

export interface InterceptedRequest {
  id: string
  method: string
  url: string
  timestamp: Date
  headers: Record<string, string>
  body?: string
  requestBody?: string
  is_modified?: boolean
  /** "websocket" 表示 WS 帧条目，缺省为 HTTP */
  kind?: string
  /** WS 帧方向：c2s（发送）/ s2c（接收） */
  direction?: string
  /** WS 帧类型：text / binary */
  frameType?: string
  sessionId?: number
  frameId?: number
}

/** 拦截开关、队列、规则与转发/丢弃动作。 */
export function useInterceptQueue() {
  const logger = useLogger()

  const interceptEnabled = ref(false)
  const selectedRequestId = ref<string | null>(null)
  const showRulesModal = ref(false)
  const showModificationModal = ref(false)
  const selectedRequestForModification = ref('')
  const selectedModificationKind = ref<'http' | 'websocket'>('http')

  const interceptRules = ref<InterceptRule[]>([])
  const interceptQueue = ref<InterceptedRequest[]>([])

  const globalSettings = reactive<GlobalSettings>({
    interceptEnabled: true,
    autoForward: false,
    maxQueueSize: 100
  })

  const selectedRequest = computed(() => {
    return interceptQueue.value.find(req => req.id === selectedRequestId.value) || null
  })

  const toggleIntercept = async () => {
    const newEnabled = !interceptEnabled.value

    try {
      await apiService.toggleIntercept(newEnabled)
      interceptEnabled.value = newEnabled
      logger.info(i18n.global.t('proxy.intercept.log.toggled'), { enabled: newEnabled })
    } catch (error) {
      logger.error('Failed to toggle intercept', { error: error instanceof Error ? error.message : error })
    }
  }

  const selectRequest = (request: InterceptedRequest) => {
    selectedRequestId.value = request.id
  }

  const modifyRequest = (requestId: string) => {
    const item = interceptQueue.value.find(req => req.id === requestId)
    selectedModificationKind.value = item?.kind === 'websocket' ? 'websocket' : 'http'
    selectedRequestForModification.value = requestId
    showModificationModal.value = true
  }

  const isWsEntry = (request: InterceptedRequest): boolean =>
    request.kind === 'websocket'

  const forwardRequest = async (requestId: string) => {
    try {
      await apiService.forwardInterceptedRequest(requestId)
      // 从队列中移除
      const index = interceptQueue.value.findIndex(req => req.id === requestId)
      if (index > -1) {
        interceptQueue.value.splice(index, 1)
      }
      // 如果是当前选中的请求，清除选择
      if (selectedRequestId.value === requestId) {
        selectedRequestId.value = null
      }
      logger.info(i18n.global.t('proxy.intercept.log.forwarded'), { requestId })
    } catch (error) {
      logger.error('Failed to forward request', { error: error instanceof Error ? error.message : error })
    }
  }

  const dropRequest = async (requestId: string) => {
    try {
      await apiService.dropInterceptedRequest(requestId)
      // 从队列中移除
      const index = interceptQueue.value.findIndex(req => req.id === requestId)
      if (index > -1) {
        interceptQueue.value.splice(index, 1)
      }
      // 如果是当前选中的请求，清除选择
      if (selectedRequestId.value === requestId) {
        selectedRequestId.value = null
      }
      logger.info(i18n.global.t('proxy.intercept.log.dropped'), { requestId })
    } catch (error) {
      logger.error('Failed to drop request', { error: error instanceof Error ? error.message : error })
    }
  }

  const forwardAll = async () => {
    try {
      await apiService.forwardAllInterceptedRequests()
      interceptQueue.value = []
      selectedRequestId.value = null
      logger.info(i18n.global.t('proxy.intercept.log.forwardedAll'))
    } catch (error) {
      logger.error('Failed to forward all requests', { error: error instanceof Error ? error.message : error })
    }
  }

  const dropAll = async () => {
    try {
      await apiService.dropAllInterceptedRequests()
      interceptQueue.value = []
      selectedRequestId.value = null
      logger.info(i18n.global.t('proxy.intercept.log.droppedAll'))
    } catch (error) {
      logger.error('Failed to drop all requests', { error: error instanceof Error ? error.message : error })
    }
  }

  const handleRulesSave = async (rules: InterceptRule[], settings: GlobalSettings) => {
    try {
      const saved = await apiService.setInterceptRules(rules.map(toBackendRule))
      interceptRules.value = Array.isArray(saved)
        ? (saved as BackendInterceptRule[]).map(fromBackendRule)
        : rules
      Object.assign(globalSettings, settings)
      logger.info(i18n.global.t('proxy.intercept.log.rulesSaved'), { rules, settings })
    } catch (error) {
      logger.error('Failed to save intercept rules', {
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }

  const handleRulesChanged = (rules: InterceptRule[]) => {
    interceptRules.value = rules
    // 实时更新规则
  }

  if (getCurrentInstance()) {
    onMounted(async () => {
      try {
        const stored = await apiService.getInterceptRules()
        if (Array.isArray(stored) && stored.length > 0) {
          interceptRules.value = (stored as BackendInterceptRule[]).map(fromBackendRule)
        }
      } catch (error) {
        logger.warn('Failed to load intercept rules', {
          error: error instanceof Error ? error.message : String(error)
        })
      }
    })
  }

  const closeModificationModal = () => {
    showModificationModal.value = false
    selectedRequestForModification.value = ''
    selectedModificationKind.value = 'http'
  }

  const handleModalForward = (id: string, action: 'forward' | 'forward_modified' | 'drop') => {
    if (action === 'forward' || action === 'forward_modified') {
      forwardRequest(id)
    } else {
      dropRequest(id)
    }
  }

  // 单个请求操作方法
  const forwardSelected = () => {
    if (selectedRequestId.value) {
      forwardRequest(selectedRequestId.value)
    }
  }

  const dropSelected = () => {
    if (selectedRequestId.value) {
      dropRequest(selectedRequestId.value)
    }
  }

  const modifySelected = () => {
    if (selectedRequestId.value) {
      modifyRequest(selectedRequestId.value)
    }
  }

  const getMethodClass = (method: string): string => {
    const classes: Record<string, string> = {
      'GET': 'method-get',
      'POST': 'method-post',
      'PUT': 'method-put',
      'DELETE': 'method-delete',
      'PATCH': 'method-patch',
      'HEAD': 'method-head',
      'OPTIONS': 'method-options',
      'WS': 'method-ws'
    }
    return classes[method] || 'method-default'
  }

  const formatTime = (timestamp: Date): string => {
    return timestamp.toLocaleTimeString()
  }

  const mapQueueItem = (item: any): InterceptedRequest => ({
    id: String(item.id),
    method: item.method,
    url: item.url,
    timestamp: new Date(item.timestamp),
    headers: item.headers || {},
    body: item.requestBody ?? item.body,
    requestBody: item.requestBody ?? item.body,
    is_modified: item.is_modified,
    kind: item.kind,
    direction: item.direction,
    frameType: item.frame_type ?? item.frameType,
    sessionId: item.session_id ?? item.sessionId,
    frameId: item.frame_id ?? item.frameId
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
      const status = await apiService.getInterceptStatus()
      interceptEnabled.value = status.enabled
      const queue = await apiService.getInterceptQueue()
      handleQueueUpdated(queue)
      logger.info(i18n.global.t('proxy.intercept.log.initDone'))
    } catch (error) {
      logger.error('Failed to initialize intercept panel', { error: error instanceof Error ? error.message : error })
    }
  }

  if (getCurrentInstance()) {
    onUnmounted(() => {
      apiService.offEvent('interceptQueueUpdated', handleQueueUpdated)
      apiService.offEvent('interceptStatusChanged', handleStatusChanged)
    })
  }

  return {
    interceptEnabled,
    selectedRequestId,
    showRulesModal,
    showModificationModal,
    selectedRequestForModification,
    selectedModificationKind,
    interceptRules,
    interceptQueue,
    globalSettings,
    selectedRequest,
    toggleIntercept,
    selectRequest,
    modifyRequest,
    isWsEntry,
    forwardRequest,
    dropRequest,
    forwardAll,
    dropAll,
    handleRulesSave,
    handleRulesChanged,
    closeModificationModal,
    handleModalForward,
    forwardSelected,
    dropSelected,
    modifySelected,
    getMethodClass,
    formatTime,
    loadInterceptState
  }
}
