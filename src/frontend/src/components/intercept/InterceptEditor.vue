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
          {{ t('proxy.intercept.editor.reset') }}
        </button>
        <button class="action-btn" @click="toggleDiffMode">
          <RiSearchEyeLine size="16" class="mr-1" />
          {{ showDiff ? t('proxy.intercept.editor.modeEdit') : t('proxy.intercept.editor.modeDiff') }}
        </button>
        <button class="action-btn" @click="toggleSearch" :class="{ active: showSearch }">
          <RiSearchLine size="16" class="mr-1" />
          {{ t('proxy.intercept.editor.search') }}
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
        <span
          v-if="hasModifications && tab.key === (isResponseEntry ? 'response' : 'request')"
          class="modified-indicator"
        >*</span>
      </button>
    </div>

    <!-- Tab Content -->
    <div class="tab-content">
      <!-- Request Tab -->
      <InterceptRequestTab
        v-if="activeTab === 'request'"
        ref="requestTab"
        :request="modifiedData"
        :header-keys="headerKeys"
        :show-search="showSearch"
        :search-query="searchQuery"
        :search-options="searchOptions"
        :current-match-index="currentMatchIndex"
        @update:method="updateRequestMethod"
        @update:url="updateRequestUrl"
        @update:body="updateRequestBody"
        @add-header="addRequestHeader"
        @remove-header="removeRequestHeader"
        @rename-header="renameRequestHeader"
        @update-header-value="setRequestHeaderValue"
        @update-header-key="setRequestHeaderKeyDraft"
        @matches-found="onMatchesFound"
        @match-index-changed="onMatchIndexChanged"
      />

      <!-- Response Tab -->
      <InterceptResponseTab
        v-if="activeTab === 'response'"
        ref="responseTab"
        :response="modifiedResponse"
        :header-keys="responseHeaderKeys"
        :show-search="showSearch"
        :search-query="searchQuery"
        :search-options="searchOptions"
        :current-match-index="currentMatchIndex"
        @update:status-code="updateResponseStatusCode"
        @update:status="updateResponseStatus"
        @update:body="updateResponseBody"
        @add-header="addResponseHeader"
        @remove-header="removeResponseHeader"
        @rename-header="renameResponseHeader"
        @update-header-value="setResponseHeaderValue"
        @update-header-key="setResponseHeaderKeyDraft"
        @matches-found="onMatchesFound"
        @match-index-changed="onMatchIndexChanged"
      />

      <!-- Diff View -->
      <div v-if="showDiff" class="diff-view">
        <div class="diff-section">
          <h4>{{ t('proxy.intercept.editor.diffTitle') }}</h4>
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
        {{ t('proxy.intercept.editor.saveMod') }}
      </button>
      <button @click="forwardOriginal" class="forward-btn">
        <RiSendPlaneLine size="16" class="mr-1" />
        {{ t('proxy.intercept.editor.fwdOriginal') }}
      </button>
      <button @click="forwardModified" class="forward-modified-btn" :disabled="!hasModifications">
        <RiSendPlaneLine size="16" class="mr-1" />
        {{ t('proxy.intercept.editor.fwdModified') }}
      </button>
      <button @click="dropRequest" class="drop-btn">
        <RiCloseLine size="16" class="mr-1" />
        {{ t('proxy.intercept.editor.drop') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'

const { t } = useI18n()
import MessageSearchBox from './MessageSearchBox.vue'
import type { SearchOptions } from './MessageSearchBox.vue'
import InterceptRequestTab from './InterceptRequestTab.vue'
import InterceptResponseTab from './InterceptResponseTab.vue'
import { useInterceptEditor } from './composables/useInterceptEditor'
import { useInterceptEditorActions } from './composables/useInterceptEditorActions'
import { useInterceptHeaderEditing } from './composables/useInterceptHeaderEditing'
import { formatTimestamp, getMethodClass } from './composables/interceptEditorFormatters'
import { 
  RiRefreshLine, 
  RiSearchEyeLine, 
  RiSearchLine,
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

const {
  originalData,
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
} = useInterceptEditor(() => props.requestId)

const {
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
} = useInterceptHeaderEditing({
  modifiedData,
  modifiedResponse,
  headerKeys,
  responseHeaderKeys
})

const {
  saveModifications,
  forwardOriginal,
  forwardModified,
  dropRequest
} = useInterceptEditorActions({
  getRequestId: () => props.requestId,
  modifiedData,
  modifiedResponse,
  isResponseEntry: () => isResponseEntry.value,
  hasResponseModifications: () => responseHasModifications.value,
  shouldEncodeBody: () =>
    bodyDecoded.value && modifiedData.body !== (originalData.value?.body ?? ''),
  onForward: (id, action) => emit('forward', id, action)
})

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
const requestTab = ref<InstanceType<typeof InterceptRequestTab>>()
const responseTab = ref<InstanceType<typeof InterceptResponseTab>>()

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
    ? requestTab.value
    : responseTab.value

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
  requestTab.value?.resetSearch()
  responseTab.value?.resetSearch()
}

const onMatchesFound = (matches: number) => {
  totalMatches.value = matches
  searchBox.value?.updateMatchInfo(currentMatchIndex.value, matches)
}

const onMatchIndexChanged = (index: number) => {
  currentMatchIndex.value = index
  searchBox.value?.updateMatchInfo(index, totalMatches.value)
}
</script>

<style scoped src="./InterceptEditor.styles.css"></style>
