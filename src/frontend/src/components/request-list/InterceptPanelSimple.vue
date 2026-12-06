<template>
  <div class="intercept-panel border-t border-gray-200 bg-gray-50">
    <!-- 拦截控制栏 -->
    <div class="intercept-header flex items-center justify-between p-3 border-b border-gray-200">
      <div class="header-left flex items-center gap-3">
        <label class="flex items-center gap-2">
          <input 
            type="checkbox" 
            :checked="localInterceptEnabled"
            @change="handleToggleIntercept"
            class="w-4 h-4"
          />
          <span class="text-sm font-medium">{{ t('proxy.intercept.interceptRequest') }}</span>
        </label>
        <span 
          :class="[
            'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
            localInterceptEnabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
          ]"
        >
          {{ localInterceptEnabled ? t('proxy.intercept.enabled') : t('proxy.intercept.disabled') }}
        </span>
        <span v-if="interceptedRequests.length > 0" class="text-sm text-gray-600">
          {{ t('proxy.intercept.queueCount', { count: interceptedRequests.length }) }}
        </span>
      </div>
      
      <div class="header-right flex items-center gap-2">
        <button
          v-if="interceptedRequests.length > 0"
          @click="handleForwardAll"
          class="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded text-on-accent bg-blue-600 hover:bg-blue-700"
        >
          <RiSendPlaneLine size="14" />
          {{ t('proxy.intercept.forwardAll') }}
        </button>
        <button
          v-if="interceptedRequests.length > 0"
          @click="handleDropAll"
          class="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded text-on-accent bg-red-600 hover:bg-red-700"
        >
          <RiDeleteBinLine size="14" />
          {{ t('proxy.intercept.dropAll') }}
        </button>
      </div>
    </div>

    <!-- 拦截规则配置 -->
    <div v-if="localInterceptEnabled" class="intercept-rules p-3 border-b border-gray-200">
      <div class="rules-header flex items-center justify-between mb-3">
        <h4 class="text-sm font-medium text-gray-900">{{ t('proxy.intercept.rules') }}</h4>
        <button
          @click="showRulesConfig = !showRulesConfig"
          class="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
        >
          <RiSettingsLine size="14" />
          {{ t('proxy.intercept.config') }}
        </button>
      </div>
      
      <div v-if="showRulesConfig" class="rules-config space-y-3">
        <div class="rule-item flex items-center gap-3">
          <label class="text-sm text-gray-700 w-20 flex-shrink-0">{{ t('proxy.intercept.urlPattern') }}:</label>
          <input
            v-model="rules.urlPattern"
            :placeholder="t('proxy.intercept.urlPatternPlaceholder')"
            class="flex-1 px-3 py-1 border border-gray-300 rounded text-sm"
            @input="updateRules"
          />
        </div>
        
        <div class="rule-item flex items-center gap-3">
          <label class="text-sm text-gray-700 w-20 flex-shrink-0">{{ t('proxy.intercept.hostname') }}:</label>
          <input
            v-model="rules.hostname"
            :placeholder="t('proxy.intercept.hostnamePlaceholder')"
            class="flex-1 px-3 py-1 border border-gray-300 rounded text-sm"
            @input="updateRules"
          />
        </div>
      </div>
    </div>

    <!-- 拦截队列 -->
    <div v-if="localInterceptEnabled && interceptedRequests.length > 0" class="intercept-queue p-3">
      <div class="queue-header flex items-center justify-between mb-3">
        <h4 class="text-sm font-medium text-gray-900">{{ t('proxy.intercept.queueTitle') }}</h4>
        <span class="text-sm text-gray-600">{{ t('proxy.intercept.count', { count: interceptedRequests.length }) }}</span>
      </div>
      
      <div class="queue-list space-y-2 max-h-64 overflow-y-auto">
        <div
          v-for="request in interceptedRequests"
          :key="request.id"
          class="queue-item flex items-center justify-between p-2 bg-white border border-gray-200 rounded cursor-pointer hover:bg-gray-50 transition-colors"
          :class="{ 'bg-blue-50 border-blue-200': selectedRequestId === request.id }"
          @click="selectRequest(request)"
        >
          <div class="item-info flex items-center gap-2 flex-1 min-w-0">
            <span 
              :class="[
                'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium',
                getMethodVariant(request.method)
              ]"
            >
              {{ request.method }}
            </span>
            <span class="truncate text-sm text-gray-700" :title="request.url">
              {{ formatUrl(request.url) }}
            </span>
            <span class="text-xs text-gray-500 flex-shrink-0">
              {{ formatTime(request.timestamp) }}
            </span>
          </div>
          
          <div class="item-actions flex items-center gap-1">
            <button
              @click.stop="handleForwardRequest(request)"
              :title="t('proxy.intercept.forwardRequest')"
              :aria-label="t('proxy.intercept.forwardRequest')"
              class="p-1 text-green-600 hover:bg-green-100 rounded"
            >
              <RiSendPlaneLine size="14" />
            </button>
            <button
              @click.stop="handleDropRequest(request)"
              :title="t('proxy.intercept.dropRequest')"
              :aria-label="t('proxy.intercept.dropRequest')"
              class="p-1 text-red-600 hover:bg-red-100 rounded"
            >
              <RiDeleteBinLine size="14" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 请求详情预览 -->
    <div v-if="selectedRequest" class="request-preview border-t border-gray-200 bg-white">
      <div class="preview-header flex items-center justify-between p-3 border-b border-gray-200">
        <h4 class="text-sm font-medium text-gray-900">{{ t('proxy.intercept.requestDetail') }}</h4>
        <button
          @click="selectedRequest = null"
          :title="t('proxy.intercept.close')"
          :aria-label="t('proxy.intercept.close')"
          class="text-gray-400 hover:text-gray-600"
        >
          <RiCloseLine size="14" />
        </button>
      </div>
      
      <div class="preview-content p-3">
        <div class="headers-content space-y-1">
          <h5 class="text-xs font-medium text-gray-700 mb-2">{{ t('proxy.intercept.requestHeaders') }}</h5>
          <template v-if="selectedRequest.headers">
            <div v-for="(value, key) in selectedRequest.headers" :key="key" class="header-item flex items-center gap-2 text-sm">
              <span class="font-medium text-gray-700">{{ key }}:</span>
              <span class="text-gray-600">{{ value }}</span>
            </div>
          </template>
          <div v-else class="text-gray-500 text-sm">{{ t('proxy.intercept.noHeaders') }}</div>
          
          <div v-if="selectedRequest.requestBody" class="mt-4">
            <h5 class="text-xs font-medium text-gray-700 mb-2">{{ t('proxy.intercept.requestBody') }}</h5>
            <div class="body-content bg-gray-50 p-3 rounded border">
              <pre class="text-sm text-gray-800 whitespace-pre-wrap break-words">{{ formatBody(selectedRequest.requestBody) }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiSendPlaneLine, RiDeleteBinLine, RiSettingsLine, RiCloseLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'

const { t } = useI18n()

interface Props {
  interceptedRequests: RequestItem[]
  interceptEnabled: boolean
}

interface Emits {
  (e: 'toggle-intercept', enabled: boolean): void
  (e: 'forward-request', request: RequestItem): void
  (e: 'drop-request', request: RequestItem): void
  (e: 'forward-all'): void
  (e: 'edit-and-forward', request: RequestItem): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

// 响应式状态
const localInterceptEnabled = ref(props.interceptEnabled)
const showRulesConfig = ref(false)
const selectedRequestId = ref<string | null>(null)
const selectedRequest = ref<RequestItem | null>(null)

// 拦截规则
const rules = ref({
  urlPattern: '',
  hostname: ''
})

// 事件处理
const handleToggleIntercept = (event: Event) => {
  const target = event.target as HTMLInputElement
  localInterceptEnabled.value = target.checked
  emit('toggle-intercept', target.checked)
}

const handleForwardRequest = (request: RequestItem) => {
  emit('forward-request', request)
  if (selectedRequestId.value === request.id) {
    selectedRequest.value = null
    selectedRequestId.value = null
  }
}

const handleDropRequest = (request: RequestItem) => {
  emit('drop-request', request)
  if (selectedRequestId.value === request.id) {
    selectedRequest.value = null
    selectedRequestId.value = null
  }
}

const handleForwardAll = () => {
  emit('forward-all')
  selectedRequest.value = null
  selectedRequestId.value = null
}

const handleDropAll = () => {
  props.interceptedRequests.forEach(request => {
    emit('drop-request', request)
  })
  selectedRequest.value = null
  selectedRequestId.value = null
}

const selectRequest = (request: RequestItem) => {
  selectedRequestId.value = String(request.id)
  selectedRequest.value = request
}

const updateRules = () => {
  console.log('拦截规则已更新:', rules.value)
}

// 格式化方法
const getMethodVariant = (method: string): string => {
  switch (method?.toUpperCase()) {
    case 'GET': return 'bg-green-100 text-green-800'
    case 'POST': return 'bg-blue-100 text-blue-800'
    case 'PUT': return 'bg-yellow-100 text-yellow-800'
    case 'DELETE': return 'bg-red-100 text-red-800'
    case 'PATCH': return 'bg-purple-100 text-purple-800'
    default: return 'bg-gray-100 text-gray-800'
  }
}

const formatUrl = (url: string): string => {
  if (!url) return '-'
  try {
    const urlObj = new URL(url)
    const path = urlObj.pathname + urlObj.search
    return path.length > 40 ? path.substring(0, 37) + '...' : path
  } catch {
    return url.length > 40 ? url.substring(0, 37) + '...' : url
  }
}

const formatTime = (timestamp: Date | number): string => {
  if (!timestamp) return '-'
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp)
  return date.toLocaleTimeString()
}

const formatBody = (body: any): string => {
  if (typeof body === 'string') {
    try {
      return JSON.stringify(JSON.parse(body), null, 2)
    } catch {
      return body
    }
  }
  return JSON.stringify(body, null, 2)
}
</script>