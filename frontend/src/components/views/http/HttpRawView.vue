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
import { ref, computed, nextTick, watch } from 'vue'
import { RiSearchLine, RiArrowUpLine, RiArrowDownLine, RiSettingsLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'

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
const searchQuery = ref('')
const showSearchSettings = ref(false)
const showLineNumbers = ref(true)
const showFontSettings = ref(false)
const currentMatch = ref(0)
const searchResults = ref<Array<{ start: number; end: number }>>([])
const contentElement = ref<HTMLElement>()

// 搜索选项
const searchOptions = ref({
  regex: false,
  caseSensitive: false,
  autoScroll: true
})

// 字体设置 - 优先使用传入的设置，否则使用默认值
const fontSizeOverride = ref<number | null>(null)
const fontFamilyOverride = ref<string | null>(null)
const currentFontSize = computed({
  get: () => fontSizeOverride.value ?? props.fontSettings?.size ?? getResponsiveFontSize(),
  set: (v: number) => { fontSizeOverride.value = v }
})
const currentFontFamily = computed({
  get: () => fontFamilyOverride.value ?? props.fontSettings?.family ?? 'Monaco, Menlo, "Ubuntu Mono", monospace',
  set: (v: string) => { fontFamilyOverride.value = v }
})
const currentLineHeight = computed(() => props.fontSettings?.lineHeight || 1.5)
const tempFontSize = ref(currentFontSize.value)
const tempFontFamily = ref(currentFontFamily.value)

// 计算属性
const contentLines = computed(() => {
  return props.content ? props.content.split('\n') : []
})

const highlightedContent = computed(() => {
  let content = escapeHtml(props.content || '')
  
  if (searchQuery.value && searchResults.value.length > 0) {
    // 高亮搜索结果
    let offset = 0

    searchResults.value.forEach((result, index) => {
      const isCurrentMatch = index === currentMatch.value
      const highlightClass = isCurrentMatch ? 'search-highlight-current' : 'search-highlight'
      const start = result.start + offset
      const end = result.end + offset
      
      const before = content.substring(0, start)
      const match = content.substring(start, end)
      const after = content.substring(end)
      
      content = before + `<span class="${highlightClass}">${match}</span>` + after
      offset += `<span class="${highlightClass}"></span>`.length
    })
  }
  
  return content
})

// 方法
function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

function handleSearch() {
  if (!searchQuery.value) {
    searchResults.value = []
    currentMatch.value = 0
    return
  }
  
  const content = props.content || ''
  const query = searchQuery.value
  const results: Array<{ start: number; end: number }> = []
  
  try {
    if (searchOptions.value.regex) {
      // 正则表达式搜索
      const flags = searchOptions.value.caseSensitive ? 'g' : 'gi'
      const regex = new RegExp(query, flags)
      let match
      
      while ((match = regex.exec(content)) !== null) {
        results.push({
          start: match.index,
          end: match.index + match[0].length
        })
        
        // 防止无限循环
        if (match[0].length === 0) {
          regex.lastIndex++
        }
      }
    } else {
      // 普通字符串搜索
      const searchText = searchOptions.value.caseSensitive ? content : content.toLowerCase()
      const searchQuery = searchOptions.value.caseSensitive ? query : query.toLowerCase()
      let index = 0
      
      while ((index = searchText.indexOf(searchQuery, index)) !== -1) {
        results.push({
          start: index,
          end: index + query.length
        })
        index++
      }
    }
  } catch (error) {
    // 正则表达式语法错误，回退到普通搜索
    console.warn('正则表达式语法错误:', error)
    const searchText = searchOptions.value.caseSensitive ? content : content.toLowerCase()
    const searchQuery = searchOptions.value.caseSensitive ? query : query.toLowerCase()
    let index = 0
    
    while ((index = searchText.indexOf(searchQuery, index)) !== -1) {
      results.push({
        start: index,
        end: index + query.length
      })
      index++
    }
  }
  
  searchResults.value = results
  currentMatch.value = 0
  
  if (results.length > 0 && searchOptions.value.autoScroll) {
    scrollToMatch()
  }
}

function findNext() {
  if (searchResults.value.length === 0) return
  
  currentMatch.value = (currentMatch.value + 1) % searchResults.value.length
  if (searchOptions.value.autoScroll) {
    scrollToMatch()
  }
}

function findPrevious() {
  if (searchResults.value.length === 0) return
  
  currentMatch.value = currentMatch.value === 0 
    ? searchResults.value.length - 1 
    : currentMatch.value - 1
  
  if (searchOptions.value.autoScroll) {
    scrollToMatch()
  }
}

function scrollToMatch() {
  nextTick(() => {
    const element = contentElement.value
    if (!element) return
    
    const highlight = element.querySelector('.search-highlight-current')
    if (highlight) {
      highlight.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      })
    }
  })
}

function applyFontSettings() {
  currentFontSize.value = tempFontSize.value
  currentFontFamily.value = tempFontFamily.value
  showFontSettings.value = false
}

function cancelFontSettings() {
  tempFontSize.value = currentFontSize.value
  tempFontFamily.value = currentFontFamily.value
  showFontSettings.value = false
}

function resetFontSettings() {
  tempFontSize.value = getResponsiveFontSize()
  tempFontFamily.value = 'Monaco, Menlo, "Ubuntu Mono", monospace'
}

function getResponsiveFontSize(): number {
  const width = window.innerWidth
  const dpr = window.devicePixelRatio || 1
  
  let fontSize = 13
  
  if (width >= 3840) {
    fontSize = 16
  } else if (width >= 2560) {
    fontSize = 15
  } else if (width >= 1920) {
    fontSize = 14
  } else if (width >= 1440) {
    fontSize = 13
  } else {
    fontSize = 12
  }
  
  // 根据设备像素比调整
  if (dpr > 2) {
    fontSize += 1
  } else if (dpr < 1) {
    fontSize -= 1
  }
  
  return Math.max(10, Math.min(20, fontSize))
}

function triggerFontSettings() {
  showFontSettings.value = true
}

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

<style scoped>
/* 搜索高亮样式 */
:deep(.search-highlight) {
  @apply bg-yellow-100 border border-yellow-400;
}

:deep(.search-highlight-current) {
  @apply bg-yellow-300 border border-yellow-600;
}
</style>