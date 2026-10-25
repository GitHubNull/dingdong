<template>
  <div class="intercept-editor">
    <!-- Editor Header -->
    <div class="editor-header">
      <div class="request-info">
        <span class="method" :class="getMethodClass(originalData?.method || '')">
          {{ originalData?.method || 'GET' }}
        </span>
        <span class="url">{{ originalData?.url || '' }}</span>
        <span class="timestamp" v-if="originalData?.timestamp">
          {{ formatTimestamp(originalData.timestamp) }}
        </span>
      </div>
      
      <div class="editor-actions">
        <button class="action-btn" @click="resetToOriginal" :disabled="!hasModifications">
          <RiRefreshLine size="16" class="mr-1" />
          重置
        </button>
        <button class="action-btn" @click="toggleDiffMode">
          <RiSearchEyeLine size="16" class="mr-1" />
          {{ showDiff ? '编辑' : '对比' }}
        </button>
        <button class="action-btn" @click="toggleSearch" :class="{ active: showSearch }">
          <RiSearchLine size="16" class="mr-1" />
          搜索
        </button>
      </div>
    </div>

    <!-- 搜索框 -->
    <MessageSearchBox
      ref="searchBox"
      :visible="showSearch"
      @search="onSearch"
      @navigate="onNavigate"
      @clear="onClearSearch"
      @close="toggleSearch"
      v-if="showSearch"
    />

    <!-- Content Tabs -->
    <div class="content-tabs">
      <button 
        v-for="tab in tabs" 
        :key="tab.key"
        :class="['tab-btn', { active: activeTab === tab.key }]"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
        <span v-if="hasModifications && tab.key === 'request'" class="modified-indicator">*</span>
      </button>
    </div>

    <!-- Tab Content -->
    <div class="tab-content">
      <!-- Request Tab -->
      <div v-if="activeTab === 'request'" class="request-editor">
        <div class="editor-section">
          <label class="section-label">HTTP方法和URL</label>
          <div class="method-url-editor">
            <select v-model="modifiedData.method" class="method-select">
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
              <option value="PATCH">PATCH</option>
              <option value="HEAD">HEAD</option>
              <option value="OPTIONS">OPTIONS</option>
            </select>
            <input 
              v-model="modifiedData.url" 
              type="text" 
              class="url-input" 
              placeholder="输入URL"
            />
          </div>
        </div>

        <div class="editor-section">
          <label class="section-label">请求头</label>
          <div class="headers-editor">
            <div
              v-for="key in Object.keys(modifiedData.headers)"
              :key="key"
              class="header-row"
            >
              <input
                v-model="headerKeys[key]"
                type="text"
                class="header-key"
                placeholder="Header名称"
                @blur="updateHeaderKey(key, headerKeys[key])"
              />
              <input 
                v-model="modifiedData.headers[key]" 
                type="text" 
                class="header-value" 
                placeholder="Header值"
              />
              <button @click="deleteHeader(key)" class="delete-header-btn">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
            <button @click="addHeader" class="add-header-btn">
              <RiAddLine size="16" class="mr-1" />
              添加Header
            </button>
          </div>
        </div>

        <div class="editor-section">
          <label class="section-label">请求体</label>
          <div class="body-editor">
            <div v-if="showSearch && searchQuery" class="search-editor">
              <SearchHighlighter
                ref="requestBodyHighlighter"
                :content="modifiedData.body"
                :search-query="searchQuery"
                :search-options="searchOptions"
                :current-match-index="currentMatchIndex"
                @matches-found="onMatchesFound"
                @match-index-changed="onMatchIndexChanged"
              />
            </div>
            <MonacoEditor
              v-else
              v-model:value="modifiedData.body"
              :language="getBodyLanguage()"
              :height="300"
              @change="onBodyChange"
            />
          </div>
        </div>
      </div>

      <!-- Response Tab -->
      <div v-if="activeTab === 'response'" class="response-editor">
        <div class="editor-section">
          <label class="section-label">状态码</label>
          <div class="status-editor">
            <input
              v-model.number="modifiedResponse.statusCode"
              type="number"
              class="status-input"
              placeholder="200"
              min="100"
              max="599"
            />
            <input 
              v-model="modifiedResponse.status" 
              type="text" 
              class="status-text-input" 
              placeholder="OK"
            />
          </div>
        </div>

        <div class="editor-section">
          <label class="section-label">响应头</label>
          <div class="headers-editor">
            <div
              v-for="key in Object.keys(modifiedResponse.headers)"
              :key="key"
              class="header-row"
            >
              <input
                v-model="responseHeaderKeys[key]"
                type="text"
                class="header-key"
                placeholder="Header名称"
                @blur="updateResponseHeaderKey(key, responseHeaderKeys[key])"
              />
              <input 
                v-model="modifiedResponse.headers[key]" 
                type="text" 
                class="header-value" 
                placeholder="Header值"
              />
              <button @click="deleteResponseHeader(key)" class="delete-header-btn">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
            <button @click="addResponseHeader" class="add-header-btn">
              <RiAddLine size="16" class="mr-1" />
              添加Header
            </button>
          </div>
        </div>

        <div class="editor-section">
          <label class="section-label">响应体</label>
          <div class="body-editor">
            <div v-if="showSearch && searchQuery" class="search-editor">
              <SearchHighlighter
                ref="responseBodyHighlighter"
                :content="modifiedResponse.body"
                :search-query="searchQuery"
                :search-options="searchOptions"
                :current-match-index="currentMatchIndex"
                @matches-found="onMatchesFound"
                @match-index-changed="onMatchIndexChanged"
              />
            </div>
            <MonacoEditor
              v-else
              v-model:value="modifiedResponse.body"
              :language="getResponseBodyLanguage()"
              :height="300"
              @change="onResponseBodyChange"
            />
          </div>
        </div>
      </div>

      <!-- Diff View -->
      <div v-if="showDiff" class="diff-view">
        <div class="diff-section">
          <h4>原始 vs 修改</h4>
          <div class="diff-container">
            <!-- This would show a diff comparison -->
            <pre class="diff-content">{{ generateDiffText() }}</pre>
          </div>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="action-buttons">
      <button @click="saveModifications" class="save-btn" :disabled="!hasModifications">
        <RiSaveLine size="16" class="mr-1" />
        保存修改
      </button>
      <button @click="forwardOriginal" class="forward-btn">
        <RiSendPlaneLine size="16" class="mr-1" />
        转发原始
      </button>
      <button @click="forwardModified" class="forward-modified-btn" :disabled="!hasModifications">
        <RiSendPlaneLine size="16" class="mr-1" />
        转发修改
      </button>
      <button @click="dropRequest" class="drop-btn">
        <RiCloseLine size="16" class="mr-1" />
        丢弃
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import MonacoEditor from '../common/MonacoEditor.vue'
import MessageSearchBox from './MessageSearchBox.vue'
import SearchHighlighter from './SearchHighlighter.vue'
import { ipcApiService } from '../../services/api/ipcApiService'
import type { InterceptedRequestRaw } from '../../services/api'
import type { SearchOptions } from './MessageSearchBox.vue'
import { 
  RiRefreshLine, 
  RiSearchEyeLine, 
  RiSearchLine,
  RiDeleteBinLine,
  RiAddLine,
  RiSaveLine,
  RiSendPlaneLine,
  RiCloseLine
} from '@remixicon/vue'

// Props
const props = defineProps<{
  requestId: string
}>()

// Emits
const emit = defineEmits<{
  forward: [id: string, action: 'forward' | 'forward_modified' | 'drop']
  close: []
}>()

// State
const originalData = ref<InterceptedRequestRaw | null>(null)
const activeTab = ref<'request' | 'response'>('request')
const showDiff = ref(false)

// 搜索相关状态
const showSearch = ref(false)
const searchQuery = ref('')
const searchOptions = ref<SearchOptions>({
  ignoreCase: true,
  useRegex: false,
  autoJump: true,
  wholeWord: false
})
const currentMatchIndex = ref(0)
const totalMatches = ref(0)

// 组件引用
const searchBox = ref<InstanceType<typeof MessageSearchBox>>()
const requestBodyHighlighter = ref<InstanceType<typeof SearchHighlighter>>()
const responseBodyHighlighter = ref<InstanceType<typeof SearchHighlighter>>()

// 编辑器本地编辑数据结构（字段必填，便于表单绑定）
interface EditableRequestData {
  method: string
  url: string
  headers: Record<string, string>
  body: string
}

interface EditableResponseData {
  statusCode: number
  status: string
  headers: Record<string, string>
  body: string
}

// Modified data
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

// Computed
const hasModifications = computed(() => {
  if (!originalData.value) return false
  
  return modifiedData.method !== originalData.value.method ||
         modifiedData.url !== originalData.value.url ||
         modifiedData.body !== originalData.value.body ||
         JSON.stringify(modifiedData.headers) !== JSON.stringify(originalData.value.headers)
})

const tabs = computed(() => [
  { key: 'request' as const, label: '请求' },
  { key: 'response' as const, label: '响应' }
])

// Methods
const loadOriginalData = async () => {
  try {
    // 从拦截队列中获取被拦截请求的原始数据
    const queue = await ipcApiService.getInterceptQueue()
    const interceptedRequest = queue.find(item => String(item.id) === String(props.requestId))

    if (!interceptedRequest) {
      throw new Error(`未找到被拦截的请求: ${props.requestId}`)
    }

    originalData.value = {
      id: String(interceptedRequest.id),
      timestamp: String(interceptedRequest.timestamp || new Date().toISOString()),
      method: interceptedRequest.method,
      url: interceptedRequest.url,
      headers: interceptedRequest.headers || {},
      body: typeof interceptedRequest.body === 'string' ? interceptedRequest.body : '',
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

// 搜索相关方法
const toggleSearch = () => {
  showSearch.value = !showSearch.value
  if (showSearch.value) {
    searchBox.value?.focus()
  } else {
    onClearSearch()
  }
}

const onSearch = (query: string, options: SearchOptions) => {
  searchQuery.value = query
  searchOptions.value = { ...options }
  currentMatchIndex.value = 0
  totalMatches.value = 0
}

const onNavigate = (direction: 'next' | 'previous') => {
  const highlighter = activeTab.value === 'request' 
    ? requestBodyHighlighter.value 
    : responseBodyHighlighter.value

  if (direction === 'next') {
    highlighter?.navigateToNext()
  } else {
    highlighter?.navigateToPrevious()
  }
}

const onClearSearch = () => {
  searchQuery.value = ''
  currentMatchIndex.value = 0
  totalMatches.value = 0
  requestBodyHighlighter.value?.resetSearch()
  responseBodyHighlighter.value?.resetSearch()
}

const onMatchesFound = (matches: number) => {
  totalMatches.value = matches
  searchBox.value?.updateMatchInfo(currentMatchIndex.value, matches)
}

const onMatchIndexChanged = (index: number) => {
  currentMatchIndex.value = index
  searchBox.value?.updateMatchInfo(index, totalMatches.value)
}

const addHeader = () => {
  const newKey = `Header-${Object.keys(modifiedData.headers).length + 1}`
  modifiedData.headers[newKey] = ''
  headerKeys.value[newKey] = newKey
}

const deleteHeader = (key: string) => {
  delete modifiedData.headers[key]
  delete headerKeys.value[key]
}

const updateHeaderKey = (oldKey: string, newKey: string | undefined) => {
  if (!newKey || oldKey === newKey) return

  const value = modifiedData.headers[oldKey]
  delete modifiedData.headers[oldKey]
  delete headerKeys.value[oldKey]

  modifiedData.headers[newKey] = value
  headerKeys.value[newKey] = newKey
}

const addResponseHeader = () => {
  const newKey = `Header-${Object.keys(modifiedResponse.headers).length + 1}`
  modifiedResponse.headers[newKey] = ''
  responseHeaderKeys.value[newKey] = newKey
}

const deleteResponseHeader = (key: string) => {
  delete modifiedResponse.headers[key]
  delete responseHeaderKeys.value[key]
}

const updateResponseHeaderKey = (oldKey: string, newKey: string | undefined) => {
  if (!newKey || oldKey === newKey) return

  const value = modifiedResponse.headers[oldKey]
  delete modifiedResponse.headers[oldKey]
  delete responseHeaderKeys.value[oldKey]

  modifiedResponse.headers[newKey] = value
  responseHeaderKeys.value[newKey] = newKey
}

const getBodyLanguage = () => {
  const contentType = modifiedData.headers['Content-Type'] || ''
  if (contentType.includes('json')) return 'json'
  if (contentType.includes('xml')) return 'xml'
  if (contentType.includes('html')) return 'html'
  return 'plaintext'
}

const getResponseBodyLanguage = () => {
  const contentType = modifiedResponse.headers['Content-Type'] || ''
  if (contentType.includes('json')) return 'json'
  if (contentType.includes('xml')) return 'xml'
  if (contentType.includes('html')) return 'html'
  return 'plaintext'
}

const onBodyChange = (value: string) => {
  modifiedData.body = value
}

const onResponseBodyChange = (value: string) => {
  modifiedResponse.body = value
}

const saveModifications = async () => {
  try {
    // Call API to save modifications
    await ipcApiService.modifyInterceptedRequest(props.requestId, modifiedData)
    console.log('Modifications saved successfully')
  } catch (error) {
    console.error('Failed to save modifications:', error)
  }
}

const forwardOriginal = async () => {
  try {
    await ipcApiService.forwardInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'forward')
  } catch (error) {
    console.error('Failed to forward original request:', error)
  }
}

const forwardModified = async () => {
  try {
    await ipcApiService.modifyInterceptedRequest(props.requestId, {
      action: 'forward_modified',
      modified_request: modifiedData,
      modified_response: modifiedResponse
    })
    await ipcApiService.forwardInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'forward_modified')
  } catch (error) {
    console.error('Failed to forward modified request:', error)
  }
}

const dropRequest = async () => {
  try {
    await ipcApiService.dropInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'drop')
  } catch (error) {
    console.error('Failed to drop request:', error)
  }
}

const generateDiffText = () => {
  if (!originalData.value) return ''
  
  return `原始请求:
${originalData.value.method} ${originalData.value.url}
${Object.entries(originalData.value.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${originalData.value.body}

修改后请求:
${modifiedData.method} ${modifiedData.url}
${Object.entries(modifiedData.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}

${modifiedData.body}`
}

const getMethodClass = (method: string) => {
  const methodClasses: Record<string, string> = {
    'GET': 'method-get',
    'POST': 'method-post',
    'PUT': 'method-put',
    'DELETE': 'method-delete',
    'PATCH': 'method-patch',
    'HEAD': 'method-head',
    'OPTIONS': 'method-options'
  }
  return methodClasses[method] || 'method-default'
}

const formatTimestamp = (timestamp: string) => {
  return new Date(timestamp).toLocaleString()
}

// Lifecycle
onMounted(() => {
  loadOriginalData()
})
</script>

<style scoped src="./InterceptEditor.styles.css"></style>