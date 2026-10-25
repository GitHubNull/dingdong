<template>
  <div class="h-full flex flex-col bg-white">
    <div class="flex justify-between items-center p-2 border-b border-gray-200 bg-gray-50 gap-2">
      <div class="flex items-center gap-2 flex-1">
        <div class="relative w-64">
          <RiSearchLine size="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input 
            v-model="searchQuery" 
            placeholder="搜索内容..."
            class="w-full pl-9 pr-2 py-2 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            @input="handleSearch"
            @keyup.enter="findNext"
          />
        </div>
        <button 
          class="w-8 h-8 border border-gray-300 bg-white text-gray-600 cursor-pointer rounded flex items-center justify-center transition-all hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
          @click="findPrevious" 
          :disabled="!searchResults.length"
          title="上一个"
        >
          <RiArrowUpLine size="16" />
        </button>
        <button 
          class="w-8 h-8 border border-gray-300 bg-white text-gray-600 cursor-pointer rounded flex items-center justify-center transition-all hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
          @click="findNext" 
          :disabled="!searchResults.length"
          title="下一个"
        >
          <RiArrowDownLine size="16" />
        </button>
        <span v-if="searchQuery" class="text-xs text-gray-600 min-w-[40px]">
          {{ currentMatch + 1 }}/{{ searchResults.length }}
        </span>
        <button 
          class="w-8 h-8 border border-gray-300 bg-white text-gray-600 cursor-pointer rounded flex items-center justify-center transition-all hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100"
          @click="showSearchSettings = !showSearchSettings"
          title="搜索设置"
        >
          <RiSettingsLine size="16" />
        </button>
      </div>
      <div class="flex gap-1">
        <button 
          class="w-8 h-8 border border-gray-300 bg-white text-gray-600 cursor-pointer rounded flex items-center justify-center transition-all hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100"
          @click="showLineNumbers = !showLineNumbers"
          :class="{ 'text-blue-600 border-blue-600 bg-blue-50': showLineNumbers }"
          title="显示/隐藏行号"
        >
          <RiListOrdered size="16" />
        </button>
        <button 
          class="w-8 h-8 border border-gray-300 bg-white text-gray-600 cursor-pointer rounded flex items-center justify-center transition-all hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100"
          @click="showFontSettings = true"
          title="字体设置"
        >
          <RiQuillPenLine size="16" />
        </button>
      </div>
    </div>

    <!-- 搜索设置面板 -->
    <div v-if="showSearchSettings" class="p-3 border-b border-gray-200 bg-gray-100 flex gap-4">
      <label class="flex items-center gap-2 text-sm text-gray-800">
        <input v-model="searchOptions.regex" type="checkbox" />
        正则表达式
      </label>
      <label class="flex items-center gap-2 text-sm text-gray-800">
        <input v-model="searchOptions.caseSensitive" type="checkbox" />
        区分大小写
      </label>
      <label class="flex items-center gap-2 text-sm text-gray-800">
        <input v-model="searchOptions.autoScroll" type="checkbox" />
        自动滚动到匹配位置
      </label>
    </div>

    <!-- 内容显示 -->
    <div class="flex-1 flex overflow-hidden">
      <div v-if="showLineNumbers" class="bg-slate-50 border-r border-slate-200 p-3 select-none min-w-[60px] text-right overflow-hidden">
        <div
          v-for="index in contentLines.length"
          :key="index"
          class="text-gray-400 font-mono text-sm"
          :style="{ 
            fontSize: currentFontSize + 'px',
            lineHeight: currentLineHeight
          }"
        >
          {{ index }}
        </div>
      </div>
      <pre 
        ref="contentElement"
        class="flex-1 m-0 p-3 font-mono whitespace-pre overflow-auto bg-white text-gray-800"
        :class="{ 'pl-4': showLineNumbers }"
        :style="{ 
          fontSize: currentFontSize + 'px',
          fontFamily: currentFontFamily,
          lineHeight: currentLineHeight
        }"
        v-html="highlightedContent"
      ></pre>
    </div>

    <!-- 字体设置对话框 -->
    <div v-if="showFontSettings" class="fixed top-0 left-0 right-0 bottom-0 z-[1000] flex items-center justify-center">
      <div class="absolute top-0 left-0 right-0 bottom-0 bg-black/50" @click="showFontSettings = false"></div>
      <div class="relative bg-white rounded-lg shadow-xl w-[400px] max-w-[90vw]">
        <div class="flex justify-between items-center p-4 border-b border-gray-200">
          <h3 class="m-0 text-lg font-semibold">字体设置</h3>
          <button class="w-8 h-8 border-none bg-transparent text-gray-600 cursor-pointer rounded flex items-center justify-center hover:bg-gray-100 hover:text-gray-800" @click="showFontSettings = false" title="关闭" aria-label="关闭">
            <RiCloseLine size="16" />
          </button>
        </div>
        <div class="p-4">
          <div class="mb-4">
            <label class="block mb-2 font-medium text-sm text-gray-800">字体大小: {{ tempFontSize }}px</label>
            <input 
              type="range"
              v-model="tempFontSize" 
              min="12" 
              max="48" 
              step="1"
              class="w-full my-2"
            />
          </div>
          <div class="mb-4">
            <label class="block mb-2 font-medium text-sm text-gray-800">字体族:</label>
            <select v-model="tempFontFamily" class="w-full p-2 border border-gray-300 rounded text-sm">
              <option value="Monaco, Menlo, 'Ubuntu Mono', monospace">Monaco</option>
              <option value="Consolas, 'Courier New', monospace">Consolas</option>
              <option value="'Source Code Pro', monospace">Source Code Pro</option>
              <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
            </select>
          </div>
          <div>
            <label class="block mb-2 font-medium text-sm text-gray-800">预览:</label>
            <pre 
              class="mt-2 p-3 bg-slate-50 border border-slate-200 rounded font-mono leading-6 text-sm"
              :style="{ 
                fontSize: tempFontSize + 'px',
                fontFamily: tempFontFamily 
              }"
            >GET /api/users HTTP/1.1
Host: example.com
Content-Type: application/json</pre>
          </div>
        </div>
        <div class="flex justify-end gap-2 p-4 border-t border-gray-200">
          <button class="px-4 py-2 rounded text-sm font-medium cursor-pointer transition-all bg-white text-gray-800 border border-gray-300 hover:bg-gray-100" @click="cancelFontSettings">取消</button>
          <button class="px-4 py-2 rounded text-sm font-medium cursor-pointer transition-all bg-white text-gray-800 border border-gray-300 hover:bg-gray-100" @click="resetFontSettings">重置</button>
          <button class="px-4 py-2 rounded text-sm font-medium cursor-pointer transition-all bg-blue-600 text-white border border-blue-600 hover:bg-blue-700 hover:border-blue-700" @click="applyFontSettings">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { RiSearchLine, RiArrowUpLine, RiArrowDownLine, RiSettingsLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'
import { useTextSearch } from './composables/useTextSearch'
import { useFontSettings } from './composables/useFontSettings'

// Props
const props = defineProps<{
  content: string
  fontSettings?: {
    family: string
    size: number
    lineHeight: number
  }
}>()

// 响应式数据
const showSearchSettings = ref(false)
const showLineNumbers = ref(true)

// 搜索选项
const searchOptions = ref({
  regex: false,
  caseSensitive: false,
  autoScroll: true
})

const contentLines = computed(() => {
  return props.content ? props.content.split('\n') : []
})

const {
  searchQuery,
  searchResults,
  currentMatch,
  contentElement,
  highlightedContent,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(
  () => props.content || '',
  searchOptions,
  { fallbackToPlainOnRegexError: true, advanceOnEmptyRegexMatch: true }
)

// 字体设置 - 优先使用传入的设置，否则使用默认值
const {
  showFontSettings,
  currentFontSize,
  currentFontFamily,
  currentLineHeight,
  tempFontSize,
  tempFontFamily,
  applyFontSettings,
  cancelFontSettings,
  resetFontSettings,
  triggerFontSettings
} = useFontSettings({
  getFontSettings: () => props.fontSettings,
  persist: false,
  loadPersisted: false,
  clampResponsiveSize: true
})

// 监听搜索选项变化
watch(() => searchOptions.value, () => {
  if (searchQuery.value) {
    handleSearch()
  }
}, { deep: true })

// 导出方法
defineExpose({
  triggerFontSettings
})
</script>

<style scoped src="./HttpRawView.styles.css"></style>