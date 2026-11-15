<template>
  <div class="request-message-viewer">
    <div class="viewer-toolbar">
      <div class="toolbar-left">
        <h3 class="viewer-title">
          <template v-if="responseData">
            {{ responseTitle }}
          </template>
          <template v-else>{{ t('proxy.intercept.msgViewer.titleFallback') }}</template>
        </h3>
        <span v-if="responseData" class="request-time">{{ formatTime(responseData.timestamp) }}</span>
      </div>

      <div class="toolbar-right">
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
            :title="t('proxy.intercept.msgViewer.searchTitle')"
          >
            <RiSearchLine size="16" />
          </button>
          <button class="toolbar-btn" @click="copyContent" :title="t('proxy.intercept.msgViewer.copy')">
            <RiFileCopyLine size="16" />
          </button>
          <button class="toolbar-btn" @click="exportContent" :title="t('proxy.intercept.msgViewer.export')">
            <RiDownloadLine size="16" />
          </button>
        </div>
      </div>
    </div>

    <div class="viewer-content">
      <div v-if="!responseData" class="empty-state">
        <RiFileTextLine size="64" class="text-gray-400 mb-4" />
        <p class="text-gray-500">{{ t('proxy.intercept.msgViewer.empty') }}</p>
      </div>

      <div v-else class="content-container">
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

        <div class="tab-content">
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
            <pre v-else class="pretty-content">{{ getPrettyContent() }}</pre>
          </div>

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

    <div v-if="responseData" class="viewer-actions">
      <button class="action-btn modify-btn" @click="emit('modify', responseData.id)">
        <RiEditLine size="16" class="mr-1" />
        {{ t('proxy.intercept.msgViewer.modify') }}
      </button>
      <button class="action-btn forward-btn" @click="emit('forward', responseData.id)">
        <RiSendPlaneLine size="16" class="mr-1" />
        {{ t('proxy.intercept.msgViewer.forward') }}
      </button>
      <button class="action-btn drop-btn" @click="emit('drop', responseData.id)">
        <RiDeleteBinLine size="16" class="mr-1" />
        {{ t('proxy.intercept.msgViewer.drop') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MessageSearchBox from './MessageSearchBox.vue'
import SearchHighlighter from './SearchHighlighter.vue'
import type { SearchOptions } from './MessageSearchBox.vue'
import {
  RiSearchLine,
  RiFileCopyLine,
  RiDownloadLine,
  RiFileTextLine,
  RiCodeLine,
  RiFileList3Line,
  RiGridLine,
  RiEditLine,
  RiSendPlaneLine,
  RiDeleteBinLine
} from '@remixicon/vue'
import {
  useResponseMessageContent,
  type InterceptedResponse
} from './composables/useResponseMessageContent'

const props = defineProps<{
  responseData?: InterceptedResponse | null
}>()

const emit = defineEmits<{
  modify: [requestId: string]
  forward: [requestId: string]
  drop: [requestId: string]
}>()

const { t } = useI18n()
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
const searchBox = ref<InstanceType<typeof MessageSearchBox>>()
const contentHighlighter = ref<InstanceType<typeof SearchHighlighter>>()

const contentTabs = computed(() => [
  { name: 'pretty', label: t('proxy.intercept.msgViewer.viewPretty'), icon: RiCodeLine },
  { name: 'raw', label: t('proxy.intercept.msgViewer.viewRaw'), icon: RiFileList3Line },
  { name: 'hex', label: t('proxy.intercept.msgViewer.viewHex'), icon: RiGridLine }
])

const responseTitle = computed(() => {
  if (!props.responseData) return ''
  const status = props.responseData.responseStatus || String(props.responseData.statusCode ?? '')
  return `${status} — ${props.responseData.method} ${props.responseData.url}`
})

const {
  getPrettyContent,
  getRawContent,
  getHexContent,
  formatTime,
  copyContent,
  exportContent
} = useResponseMessageContent(() => props.responseData, () => activeTab.value)

const toggleSearch = () => {
  showSearch.value = !showSearch.value
  if (showSearch.value) searchBox.value?.focus()
  else onClearSearch()
}

const onSearch = (query: string, options: SearchOptions) => {
  searchQuery.value = query
  searchOptions.value = { ...options }
  currentMatchIndex.value = 0
  totalMatches.value = 0
}

const onNavigate = (direction: 'next' | 'previous') => {
  if (direction === 'next') contentHighlighter.value?.navigateToNext()
  else contentHighlighter.value?.navigateToPrevious()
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
</script>

<style scoped src="./RequestMessageViewer.styles.css"></style>
