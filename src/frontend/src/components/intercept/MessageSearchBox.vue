<template>
  <div class="message-search-box">
    <!-- 搜索输入框和控制按钮 -->
    <div class="search-main">
      <div class="search-input-group">
        <RiSearchLine size="16" class="search-icon" />
        <input
          ref="searchInput"
          v-model="searchQuery"
          type="text"
          class="search-input"
          :placeholder="t('proxy.intercept.searchBox.placeholder')"
          @input="onSearchInput"
          @keydown="onKeyDown"
        />
        <div class="search-count" v-if="searchQuery">
          {{ currentMatchIndex > 0 ? currentMatchIndex : 0 }}/{{ totalMatches }}
        </div>
        <button
          class="search-btn"
          @click="clearSearch"
          v-if="searchQuery"
          :title="t('proxy.intercept.searchBox.clear')"
        >
          <RiCloseLine size="14" />
        </button>
      </div>
      
      <!-- 导航按钮 -->
      <div class="search-navigation">
        <button
          class="nav-btn"
          @click="navigateToPrevious"
          :disabled="totalMatches === 0"
          :title="t('proxy.intercept.searchBox.prev')"
        >
          <RiArrowUpLine size="16" />
        </button>
        <button
          class="nav-btn"
          @click="navigateToNext"
          :disabled="totalMatches === 0"
          :title="t('proxy.intercept.searchBox.next')"
        >
          <RiArrowDownLine size="16" />
        </button>
        <button
          class="options-btn"
          @click="toggleAdvancedOptions"
          :class="{ active: showAdvancedOptions }"
          :title="t('proxy.intercept.searchBox.options')"
        >
          <RiSettings3Line size="16" />
        </button>
      </div>
    </div>

    <!-- 高级搜索选项 -->
    <div class="advanced-options" v-if="showAdvancedOptions">
      <div class="option-group">
        <label class="option-item">
          <input
            type="checkbox"
            v-model="searchOptions.ignoreCase"
            @change="onOptionsChange"
          />
          <span class="option-text">{{ t('proxy.intercept.searchBox.ignoreCase') }}</span>
        </label>
        
        <label class="option-item">
          <input
            type="checkbox"
            v-model="searchOptions.useRegex"
            @change="onOptionsChange"
          />
          <span class="option-text">{{ t('proxy.intercept.searchBox.regex') }}</span>
        </label>
        
        <label class="option-item">
          <input
            type="checkbox"
            v-model="searchOptions.autoJump"
            @change="onOptionsChange"
          />
          <span class="option-text">{{ t('proxy.intercept.searchBox.autoJump') }}</span>
        </label>
        
        <label class="option-item">
          <input
            type="checkbox"
            v-model="searchOptions.wholeWord"
            @change="onOptionsChange"
          />
          <span class="option-text">{{ t('proxy.intercept.searchBox.wholeWord') }}</span>
        </label>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, reactive, watch, nextTick } from 'vue'

const { t } = useI18n()
import {
  RiSearchLine,
  RiCloseLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiSettings3Line
} from '@remixicon/vue'

// 搜索配置接口
export interface SearchOptions {
  ignoreCase: boolean
  useRegex: boolean
  autoJump: boolean
  wholeWord: boolean
}

// Props
const props = defineProps<{
  visible?: boolean
}>()

// Emits
const emit = defineEmits<{
  search: [query: string, options: SearchOptions]
  navigate: [direction: 'next' | 'previous']
  clear: []
  close: []
}>()

// 响应式数据
const searchInput = ref<HTMLInputElement>()
const searchQuery = ref('')
const showAdvancedOptions = ref(false)
const currentMatchIndex = ref(0)
const totalMatches = ref(0)

// 搜索选项
const searchOptions = reactive<SearchOptions>({
  ignoreCase: true,
  useRegex: false,
  autoJump: true,
  wholeWord: false
})

// 方法
const onSearchInput = () => {
  emit('search', searchQuery.value, { ...searchOptions })
}

const onOptionsChange = () => {
  if (searchQuery.value) {
    emit('search', searchQuery.value, { ...searchOptions })
  }
}

const navigateToNext = () => {
  if (totalMatches.value > 0) {
    emit('navigate', 'next')
  }
}

const navigateToPrevious = () => {
  if (totalMatches.value > 0) {
    emit('navigate', 'previous')
  }
}

const clearSearch = () => {
  searchQuery.value = ''
  currentMatchIndex.value = 0
  totalMatches.value = 0
  emit('clear')
}

const toggleAdvancedOptions = () => {
  showAdvancedOptions.value = !showAdvancedOptions.value
}

const onKeyDown = (event: KeyboardEvent) => {
  switch (event.key) {
    case 'Escape':
      emit('close')
      break
    case 'F3':
      event.preventDefault()
      if (event.shiftKey) {
        navigateToPrevious()
      } else {
        navigateToNext()
      }
      break
    case 'Enter':
      event.preventDefault()
      if (event.shiftKey) {
        navigateToPrevious()
      } else {
        navigateToNext()
      }
      break
  }
}

// 暴露方法给父组件
const updateMatchInfo = (current: number, total: number) => {
  currentMatchIndex.value = current
  totalMatches.value = total
}

const focus = async () => {
  await nextTick()
  searchInput.value?.focus()
}

const getSearchQuery = () => searchQuery.value
const getSearchOptions = () => ({ ...searchOptions })

// 监听显示状态
watch(() => props.visible, (visible) => {
  if (visible) {
    focus()
  }
})

// 暴露给父组件
defineExpose({
  updateMatchInfo,
  focus,
  getSearchQuery,
  getSearchOptions,
  clearSearch
})
</script>

<style scoped>
.message-search-box {
  @apply border-b border-gray-200 bg-white;
}

.search-main {
  @apply flex items-center gap-3 p-3;
}

.search-input-group {
  @apply flex-1 flex items-center relative border border-gray-300 rounded-md bg-white;
}

.search-icon {
  @apply absolute left-3 text-gray-400;
}

.search-input {
  @apply flex-1 pl-10 pr-20 py-2 text-sm border-none outline-none bg-transparent;
}

.search-input:focus {
  @apply ring-0;
}

.search-count {
  @apply absolute right-8 text-xs text-gray-500 bg-white px-2;
}

.search-btn {
  @apply absolute right-2 p-1 text-gray-400 hover:text-gray-600 transition-colors;
}

.search-navigation {
  @apply flex items-center gap-1;
}

.nav-btn {
  @apply p-2 text-gray-600 border border-gray-300 rounded hover:bg-gray-50 
         disabled:opacity-50 disabled:cursor-not-allowed transition-colors;
}

.options-btn {
  @apply p-2 text-gray-600 border border-gray-300 rounded hover:bg-gray-50 transition-colors;
}

.options-btn.active {
  @apply bg-blue-50 border-blue-300 text-blue-600;
}

.advanced-options {
  @apply px-3 pb-3 border-t border-gray-100;
}

.option-group {
  @apply flex flex-wrap gap-4 pt-3;
}

.option-item {
  @apply flex items-center gap-2 cursor-pointer;
}

.option-item input[type="checkbox"] {
  @apply w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500;
}

.option-text {
  @apply text-sm text-gray-700 select-none;
}

/* 聚焦状态 */
.search-input-group:focus-within {
  @apply border-blue-500 ring-1 ring-blue-500;
}

/* 响应式设计 */
@media (max-width: 640px) {
  .search-main {
    @apply flex-col gap-2;
  }
  
  .option-group {
    @apply flex-col gap-2;
  }
}
</style>