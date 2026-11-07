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
import { useMessageContent, type InterceptedRequest } from './composables/useMessageContent'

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

// 报文内容构建、复制与导出
const {
  getPrettyContent,
  getRawContent,
  getHexContent,
  formatTime,
  copyContent,
  exportContent
} = useMessageContent(() => props.requestData, () => activeTab.value)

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

<style scoped src="./RequestMessageViewer.styles.css"></style>