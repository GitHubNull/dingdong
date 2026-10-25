<template>
  <div class="intercept-panel">
    <!-- 拦截控制栏 -->
    <div class="intercept-header">
      <div class="header-left">
        <GSwitch
          v-model="localInterceptEnabled"
          @change="handleToggleIntercept"
        >
          拦截请求
        </GSwitch>
        <GBadge 
          :variant="localInterceptEnabled ? 'success' : 'secondary'"
          size="small"
        >
          {{ localInterceptEnabled ? '已启用' : '已禁用' }}
        </GBadge>
        <span v-if="interceptedRequests.length > 0" class="queue-info">
          队列中: {{ interceptedRequests.length }} 个请求
        </span>
      </div>
      
      <div class="header-right">
        <GButton
          v-if="interceptedRequests.length > 0"
          variant="primary"
          size="sm"
          @click="handleForwardAll"
        >
          <RiSendPlaneLine size="14" />
          转发全部
        </GButton>
        <GButton
          v-if="interceptedRequests.length > 0"
          variant="danger"
          size="sm"
          @click="handleDropAll"
        >
          <RiDeleteBinLine size="14" />
          丢弃全部
        </GButton>
      </div>
    </div>

    <!-- 拦截规则配置 -->
    <div v-if="localInterceptEnabled" class="intercept-rules">
      <div class="rules-header">
        <h4>拦截规则</h4>
        <GButton
          variant="icon"
          size="sm"
          @click="showRulesConfig = !showRulesConfig"
        >
          <RiSettingsLine size="14" />
          配置
        </GButton>
      </div>
      
      <div v-if="showRulesConfig" class="rules-config">
        <div class="rule-item">
          <label>URL 模式:</label>
          <GInput
            v-model="rules.urlPattern"
            placeholder="例如: *.example.com/*"
            @input="updateRules"
          />
        </div>
        
        <div class="rule-item">
          <label>HTTP 方法:</label>
          <GSelect
            v-model="rules.methods"
            :options="methodOptions"
            placeholder="选择方法"
            @change="updateRules"
          />
        </div>
        
        <div class="rule-item">
          <label>内容类型:</label>
          <GInput
            v-model="rules.contentType"
            placeholder="例如: application/json"
            @input="updateRules"
          />
        </div>
        
        <div class="rule-item">
          <label>主机名:</label>
          <GInput
            v-model="rules.hostname"
            placeholder="例如: api.example.com"
            @input="updateRules"
          />
        </div>
      </div>
    </div>

    <!-- 拦截队列 -->
    <div v-if="localInterceptEnabled && interceptedRequests.length > 0" class="intercept-queue">
      <div class="queue-header">
        <h4>等待处理的请求</h4>
        <span class="queue-count">{{ interceptedRequests.length }} 个</span>
      </div>
      
      <div class="queue-list">
        <div
          v-for="request in interceptedRequests"
          :key="request.id"
          class="queue-item"
          :class="{ 'selected': selectedRequestId === request.id }"
          @click="selectRequest(request)"
        >
          <div class="item-info">
            <GBadge 
              :variant="getMethodVariant(request.method)"
              size="small"
            >
              {{ request.method }}
            </GBadge>
            <span class="url" :title="request.url">
              {{ formatUrl(request.url) }}
            </span>
            <span class="time">
              {{ formatTime(request.timestamp) }}
            </span>
          </div>
          
          <div class="item-actions">
            <GButton
              variant="success"
              size="sm"
              icon-only
              @click.stop="handleForwardRequest(request)"
              title="转发请求"
              aria-label="转发请求"
            >
              <RiSendPlaneLine size="14" />
            </GButton>
            <GButton
              variant="warning"
              size="sm"
              icon-only
              @click.stop="handleEditAndForward(request)"
              title="编辑并转发"
              aria-label="编辑并转发"
            >
              <RiEditLine size="14" />
            </GButton>
            <GButton
              variant="danger"
              size="sm"
              icon-only
              @click.stop="handleDropRequest(request)"
              title="丢弃请求"
              aria-label="丢弃请求"
            >
              <RiDeleteBinLine size="14" />
            </GButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 请求详情预览 -->
    <div v-if="selectedRequest" class="request-preview">
      <div class="preview-header">
        <h4>请求详情</h4>
        <GButton
          variant="icon"
          size="sm"
          icon-only
          @click="selectedRequest = null"
          title="关闭"
          aria-label="关闭"
        >
          <RiCloseLine size="14" />
        </GButton>
      </div>
      
      <div class="preview-content">
        <GTabs v-model="activeTab" :tabs="tabItems">
          <GTabPanel name="headers" :active-tab="activeTab">
            <div class="headers-content">
              <template v-if="selectedRequest.headers">
                <div v-for="(value, key) in selectedRequest.headers" :key="key" class="header-item">
                  <span class="header-key">{{ key }}:</span>
                  <span class="header-value">{{ value }}</span>
                </div>
              </template>
              <div v-else class="text-gray-500 text-sm">无请求头</div>
            </div>
          </GTabPanel>
          
          <GTabPanel name="body" :active-tab="activeTab" v-if="selectedRequest.requestBody">
            <div class="body-content">
              <pre>{{ formatBody(selectedRequest.requestBody) }}</pre>
            </div>
          </GTabPanel>
        </GTabs>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { RiSendPlaneLine, RiDeleteBinLine, RiSettingsLine, RiEditLine, RiCloseLine } from '@remixicon/vue'
import GSwitch from '../ui/basic/GSwitch.vue'
import GButton from '../ui/basic/GButton.vue'
import GBadge from '../ui/display/GBadge.vue'
import GInput from '../ui/basic/GInput.vue'
import GSelect from '../ui/basic/GSelect.vue'
import GTabPanel from '../ui/navigation/GTabPanel.vue'
import GTabs from '../ui/navigation/GTabs.vue'
import type { RequestItem } from '../../services/api'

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
const activeTab = ref('headers')

// 拦截规则
const rules = ref({
  urlPattern: '',
  methods: '',
  contentType: '',
  hostname: ''
})

// 方法选项
const methodOptions = [
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'PUT', value: 'PUT' },
  { label: 'DELETE', value: 'DELETE' },
  { label: 'PATCH', value: 'PATCH' },
  { label: 'OPTIONS', value: 'OPTIONS' },
  { label: 'HEAD', value: 'HEAD' }
]

// Tab选项
const tabItems = computed(() => {
  const tabs = [
    { name: 'headers', label: 'Headers' }
  ]
  
  if (selectedRequest.value?.requestBody) {
    tabs.push({ name: 'body', label: 'Body' })
  }
  
  return tabs
})

// 事件处理
const handleToggleIntercept = (enabled: boolean) => {
  localInterceptEnabled.value = enabled
  emit('toggle-intercept', enabled)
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

const handleEditAndForward = (request: RequestItem) => {
  emit('edit-and-forward', request)
}

const selectRequest = (request: RequestItem) => {
  selectedRequestId.value = String(request.id)
  selectedRequest.value = request
}

const updateRules = () => {
  // 规则更新逻辑
  console.log('拦截规则已更新:', rules.value)
}

// 格式化方法
type BadgeVariant = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'method-get' | 'method-post' | 'method-put' | 'method-delete' | 'method-patch' | 'method-other' | 'status-success' | 'status-info' | 'status-warning' | 'status-danger' | 'status-default'

const getMethodVariant = (method: string): BadgeVariant => {
  switch (method?.toUpperCase()) {
    case 'GET': return 'success'
    case 'POST': return 'primary'
    case 'PUT': return 'warning'
    case 'DELETE': return 'danger'
    case 'PATCH': return 'info'
    default: return 'secondary'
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

<style scoped>
.intercept-panel {
  @apply border-t border-gray-200 bg-gray-50;
}

.intercept-header {
  @apply flex items-center justify-between p-3 border-b border-gray-200;
}

.header-left {
  @apply flex items-center gap-3;
}

.header-right {
  @apply flex items-center gap-2;
}

.queue-info {
  @apply text-sm text-gray-600;
}

.intercept-rules {
  @apply p-3 border-b border-gray-200;
}

.rules-header {
  @apply flex items-center justify-between mb-3;
}

.rules-header h4 {
  @apply text-sm font-medium text-gray-900;
}

.rules-config {
  @apply space-y-3;
}

.rule-item {
  @apply flex items-center gap-3;
}

.rule-item label {
  @apply text-sm text-gray-700 w-20 flex-shrink-0;
}

.intercept-queue {
  @apply p-3;
}

.queue-header {
  @apply flex items-center justify-between mb-3;
}

.queue-header h4 {
  @apply text-sm font-medium text-gray-900;
}

.queue-count {
  @apply text-sm text-gray-600;
}

.queue-list {
  @apply space-y-2 max-h-64 overflow-y-auto;
}

.queue-item {
  @apply flex items-center justify-between p-2 bg-white border border-gray-200 rounded cursor-pointer hover:bg-gray-50 transition-colors;
}

.queue-item.selected {
  @apply bg-blue-50 border-blue-200;
}

.item-info {
  @apply flex items-center gap-2 flex-1 min-w-0;
}

.url {
  @apply truncate text-sm text-gray-700;
}

.time {
  @apply text-xs text-gray-500 flex-shrink-0;
}

.item-actions {
  @apply flex items-center gap-1;
}

.request-preview {
  @apply border-t border-gray-200 bg-white;
}

.preview-header {
  @apply flex items-center justify-between p-3 border-b border-gray-200;
}

.preview-header h4 {
  @apply text-sm font-medium text-gray-900;
}

.preview-content {
  @apply p-3;
}

.headers-content {
  @apply space-y-1;
}

.header-item {
  @apply flex items-center gap-2 text-sm;
}

.header-key {
  @apply font-medium text-gray-700;
}

.header-value {
  @apply text-gray-600;
}

.body-content {
  @apply bg-gray-50 p-3 rounded border;
}

.body-content pre {
  @apply text-sm text-gray-800 whitespace-pre-wrap break-words;
}
</style>