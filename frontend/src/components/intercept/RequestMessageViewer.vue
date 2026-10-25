<template>
  <div class="request-message-viewer">
    <!-- 工具栏 -->
    <div class="viewer-toolbar">
      <div class="toolbar-left">
        <h3 class="viewer-title">
          {{ requestData ? `${requestData.method} ${requestData.url}` : '请求详情' }}
        </h3>
        <span v-if="requestData" class="request-time">
          {{ formatTime(requestData.timestamp) }}
        </span>
      </div>
      
      <div class="toolbar-right">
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
        
        <div class="toolbar-actions">
          <button 
            class="toolbar-btn" 
            @click="toggleSearch"
            :class="{ active: showSearch }"
            title="搜索报文内容"
          >
            <RiSearchLine size="16" />
          </button>
          
          <button class="toolbar-btn" @click="copyContent" title="复制内容">
            <RiFileCopyLine size="16" />
          </button>
          
          <button class="toolbar-btn" @click="exportContent" title="导出内容">
            <RiDownloadLine size="16" />
          </button>
          
          <button class="toolbar-btn" @click="wrapContent" title="自动换行">
            <RiTextWrap size="16" />
          </button>
        </div>
      </div>
    </div>
    
    <!-- 内容显示区域 -->
    <div class="viewer-content">
      <div v-if="!requestData" class="empty-state">
        <RiFileTextLine size="64" class="text-gray-400 mb-4" />
        <p class="text-gray-500">请选择一个拦截的请求</p>
      </div>
      
      <div v-else class="content-container">
        <!-- 标签页 -->
        <div class="content-tabs">
          <button
            v-for="tab in contentTabs"
            :key="tab.name"
            :class="['tab-btn', { active: activeTab === tab.name }]"
            @click="activeTab = tab.name"
          >
            <component :is="tab.icon" size="16" class="mr-2" />
            {{ tab.label }}
          </button>
        </div>
        
        <!-- 标签页内容 -->
        <div class="tab-content">
          <!-- 美化视图 -->
          <div v-if="activeTab === 'pretty'" class="content-view">
            <div v-if="showSearch && searchQuery" class="search-content">
              <SearchHighlighter
                ref="contentHighlighter"
                :content="getPrettyContent()"
                :search-query="searchQuery"
                :search-options="searchOptions"
                :current-match-index="currentMatchIndex"
                @matches-found="onMatchesFound"
                @match-index-changed="onMatchIndexChanged"
              />
            </div>
            <div v-else class="pretty-content" v-html="getPrettyContent()"></div>
          </div>
          
          <!-- 原始视图 -->
          <div v-if="activeTab === 'raw'" class="content-view">
            <div v-if="showSearch && searchQuery" class="search-content">
              <SearchHighlighter
                ref="contentHighlighter"
                :content="getRawContent()"
                :search-query="searchQuery"
                :search-options="searchOptions"
                :current-match-index="currentMatchIndex"
                @matches-found="onMatchesFound"
                @match-index-changed="onMatchIndexChanged"
              />
            </div>
            <pre v-else class="raw-content">{{ getRawContent() }}</pre>
          </div>
          
          <!-- 十六进制视图 -->
          <div v-if="activeTab === 'hex'" class="content-view">
            <div v-if="showSearch && searchQuery" class="search-content">
              <SearchHighlighter
                ref="contentHighlighter"
                :content="getHexContent()"
                :search-query="searchQuery"
                :search-options="searchOptions"
                :current-match-index="currentMatchIndex"
                @matches-found="onMatchesFound"
                @match-index-changed="onMatchIndexChanged"
              />
            </div>
            <pre v-else class="hex-content">{{ getHexContent() }}</pre>
          </div>
        </div>
      </div>
    </div>
    
    <!-- 操作按钮区域 -->
    <div v-if="requestData" class="viewer-actions">
      <button class="action-btn modify-btn" @click="modifyRequest">
        <RiEditLine size="16" class="mr-1" />
        修改请求
      </button>
      
      <button class="action-btn forward-btn" @click="forwardRequest">
        <RiSendPlaneLine size="16" class="mr-1" />
        转发请求
      </button>
      
      <button class="action-btn drop-btn" @click="dropRequest">
        <RiDeleteBinLine size="16" class="mr-1" />
        丢弃请求
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import MessageSearchBox from './MessageSearchBox.vue'
import SearchHighlighter from './SearchHighlighter.vue'
import type { SearchOptions } from './MessageSearchBox.vue'
import {
  RiSearchLine,
  RiFileCopyLine,
  RiDownloadLine,
  RiTextWrap,
  RiFileTextLine,
  RiCodeLine,
  RiFileList3Line,
  RiGridLine,
  RiEditLine,
  RiSendPlaneLine,
  RiDeleteBinLine
} from '@remixicon/vue'

// 拦截请求接口
interface InterceptedRequest {
  id: string
  method: string
  url: string
  timestamp: Date
  headers: Record<string, string>
  body?: string
  requestBody?: string
}

// Props
const props = defineProps<{
  requestData?: InterceptedRequest | null
}>()

// Emits
const emit = defineEmits<{
  modify: [requestId: string]
  forward: [requestId: string]
  drop: [requestId: string]
}>()

// 响应式数据
const activeTab = ref('pretty')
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
const contentHighlighter = ref<InstanceType<typeof SearchHighlighter>>()

// 标签页配置
const contentTabs = computed(() => [
  { name: 'pretty', label: '美化', icon: RiCodeLine },
  { name: 'raw', label: '原始', icon: RiFileList3Line },
  { name: 'hex', label: '十六进制', icon: RiGridLine }
])

// 方法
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
  if (direction === 'next') {
    contentHighlighter.value?.navigateToNext()
  } else {
    contentHighlighter.value?.navigateToPrevious()
  }
}

const onClearSearch = () => {
  searchQuery.value = ''
  currentMatchIndex.value = 0
  totalMatches.value = 0
  contentHighlighter.value?.resetSearch()
}

const onMatchesFound = (matches: number) => {
  totalMatches.value = matches
  searchBox.value?.updateMatchInfo(currentMatchIndex.value, matches)
}

const onMatchIndexChanged = (index: number) => {
  currentMatchIndex.value = index
  searchBox.value?.updateMatchInfo(index, totalMatches.value)
}

const getPrettyContent = (): string => {
  if (!props.requestData) return ''
  
  // 构建完整的HTTP请求格式
  let content = `${props.requestData.method} ${props.requestData.url} HTTP/1.1\n`
  
  // 添加请求头
  Object.entries(props.requestData.headers).forEach(([key, value]) => {
    content += `${key}: ${value}\n`
  })
  
  content += '\n'
  
  // 添加请求体
  if (props.requestData.body || props.requestData.requestBody) {
    const body = props.requestData.body || props.requestData.requestBody || ''
    try {
      // 尝试格式化JSON
      const jsonBody = JSON.parse(body)
      content += JSON.stringify(jsonBody, null, 2)
    } catch {
      // 如果不是JSON，直接显示
      content += body
    }
  }
  
  return content
}

const getRawContent = (): string => {
  if (!props.requestData) return ''
  
  // 原始HTTP请求格式
  let content = `${props.requestData.method} ${props.requestData.url} HTTP/1.1\r\n`
  
  Object.entries(props.requestData.headers).forEach(([key, value]) => {
    content += `${key}: ${value}\r\n`
  })
  
  content += '\r\n'
  
  if (props.requestData.body || props.requestData.requestBody) {
    content += props.requestData.body || props.requestData.requestBody || ''
  }
  
  return content
}

const getHexContent = (): string => {
  if (!props.requestData) return ''
  
  const rawContent = getRawContent()
  const encoder = new TextEncoder()
  const bytes = encoder.encode(rawContent)
  
  let hexContent = ''
  for (let i = 0; i < bytes.length; i += 16) {
    // 地址
    const address = i.toString(16).padStart(8, '0')
    hexContent += address + '  '
    
    // 十六进制值
    const hexBytes = []
    const asciiBytes = []
    
    for (let j = 0; j < 16; j++) {
      if (i + j < bytes.length) {
        const byte = bytes[i + j]
        hexBytes.push(byte.toString(16).padStart(2, '0'))
        asciiBytes.push(byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.')
      } else {
        hexBytes.push('  ')
        asciiBytes.push(' ')
      }
    }
    
    hexContent += hexBytes.slice(0, 8).join(' ') + '  '
    hexContent += hexBytes.slice(8).join(' ') + '  |'
    hexContent += asciiBytes.join('') + '|\n'
  }
  
  return hexContent
}

const formatTime = (timestamp: Date): string => {
  return timestamp.toLocaleTimeString()
}

const copyContent = async () => {
  const content = activeTab.value === 'pretty' ? getPrettyContent() :
                 activeTab.value === 'raw' ? getRawContent() :
                 getHexContent()
  
  try {
    await navigator.clipboard.writeText(content)
    console.log('内容已复制到剪贴板')
  } catch (err) {
    console.error('复制失败:', err)
  }
}

const exportContent = () => {
  const content = activeTab.value === 'pretty' ? getPrettyContent() :
                 activeTab.value === 'raw' ? getRawContent() :
                 getHexContent()
  
  const blob = new Blob([content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `request_${props.requestData?.id || 'unknown'}_${activeTab.value}.txt`
  a.click()
  URL.revokeObjectURL(url)
}

const wrapContent = () => {
  // 切换自动换行功能
  console.log('切换自动换行')
}

const modifyRequest = () => {
  if (props.requestData) {
    emit('modify', props.requestData.id)
  }
}

const forwardRequest = () => {
  if (props.requestData) {
    emit('forward', props.requestData.id)
  }
}

const dropRequest = () => {
  if (props.requestData) {
    emit('drop', props.requestData.id)
  }
}
</script>

<style scoped>
.request-message-viewer {
  @apply flex flex-col h-full bg-white border border-gray-200 rounded-lg;
}

.viewer-toolbar {
  @apply flex items-center justify-between p-4 border-b border-gray-200;
}

.toolbar-left {
  @apply flex items-center gap-4;
}

.viewer-title {
  @apply text-lg font-semibold text-gray-900;
}

.request-time {
  @apply text-sm text-gray-500;
}

.toolbar-right {
  @apply flex items-center gap-3;
}

.toolbar-actions {
  @apply flex items-center gap-2;
}

.toolbar-btn {
  @apply p-2 text-gray-600 border border-gray-300 rounded hover:bg-gray-50 
         transition-colors;
}

.toolbar-btn.active {
  @apply bg-blue-50 border-blue-300 text-blue-600;
}

.viewer-content {
  @apply flex-1 flex flex-col overflow-hidden;
}

.empty-state {
  @apply flex-1 flex flex-col items-center justify-center text-center;
}

.content-container {
  @apply flex-1 flex flex-col overflow-hidden;
}

.content-tabs {
  @apply flex border-b border-gray-200;
}

.tab-btn {
  @apply px-4 py-2 text-sm font-medium text-gray-600 border-b-2 border-transparent
         hover:text-gray-800 hover:border-gray-300 transition-colors
         flex items-center;
}

.tab-btn.active {
  @apply text-blue-600 border-blue-500;
}

.tab-content {
  @apply flex-1 overflow-hidden;
}

.content-view {
  @apply h-full overflow-auto;
}

.search-content {
  @apply p-4;
}

.pretty-content {
  @apply p-4 font-mono text-sm whitespace-pre-wrap;
}

.raw-content {
  @apply p-4 font-mono text-sm whitespace-pre-wrap bg-gray-50;
}

.hex-content {
  @apply p-4 font-mono text-xs whitespace-pre bg-gray-50;
}

.viewer-actions {
  @apply flex items-center justify-end gap-3 p-4 border-t border-gray-200;
}

.action-btn {
  @apply px-3 py-2 text-sm font-medium rounded-md transition-colors
         flex items-center;
}

.modify-btn {
  @apply bg-blue-600 text-white hover:bg-blue-700;
}

.forward-btn {
  @apply bg-green-600 text-white hover:bg-green-700;
}

.drop-btn {
  @apply bg-red-600 text-white hover:bg-red-700;
}
</style>