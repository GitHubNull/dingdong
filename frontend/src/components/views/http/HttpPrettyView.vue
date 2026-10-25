<template>
  <div class="h-full flex flex-col bg-white">
    <GToolbar variant="compact" background="light" :gap="12">
      <template #left>
        <div class="flex items-center gap-3">
          <GSearchInput
            v-model="searchQuery"
            placeholder="搜索内容..."
            :showSettings="true"
            @search="handleSearch"
            @update:searchOptions="updateSearchOptions"
            class="w-64"
          />
          <div class="flex items-center gap-1">
            <GButton 
              variant="toolbar"
              size="sm"
              @click="findPrevious" 
              :disabled="!searchResults.length"
              title="上一个"
            >
              <RiArrowUpLine size="14" />
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              @click="findNext" 
              :disabled="!searchResults.length"
              title="下一个"
            >
              <RiArrowDownLine size="14" />
            </GButton>
            <span v-if="searchQuery" class="text-xs text-gray-600 min-w-[60px] ml-2">
              {{ currentMatch + 1 }}/{{ searchResults.length }}
            </span>
          </div>
        </div>
      </template>
      
      <template #right>
        <div class="flex items-center gap-2">
          <GButton 
            variant="toolbar"
            size="sm"
            @click="showLineNumbers = !showLineNumbers"
            :class="{ 'active': showLineNumbers }"
            title="显示/隐藏行号"
          >
            <RiListOrdered size="14" />
          </GButton>
          <GButton 
            variant="toolbar"
            size="sm"
            @click="showFontSettings = true"
            title="字体设置"
          >
            <RiQuillPenLine size="14" />
          </GButton>
        </div>
      </template>
    </GToolbar>


    <!-- HTTP内容显示 -->
    <div class="flex-1 flex overflow-hidden">
      <div v-if="showLineNumbers" class="bg-slate-50 border-r border-slate-200 p-3 select-none min-w-[60px] text-right overflow-hidden">
        <div
          v-for="index in formattedLines.length"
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
          <GButton variant="toolbar" size="sm" @click="showFontSettings = false" title="关闭" aria-label="关闭">
            <RiCloseLine size="14" />
          </GButton>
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
            <GSelect 
              v-model="tempFontFamily" 
              :options="[
                { label: 'Monaco', value: 'Monaco, Menlo, \'Ubuntu Mono\', monospace' },
                { label: 'Consolas', value: 'Consolas, \'Courier New\', monospace' },
                { label: 'Source Code Pro', value: '\'Source Code Pro\', monospace' },
                { label: 'JetBrains Mono', value: '\'JetBrains Mono\', monospace' }
              ]" 
            />
          </div>
          <div>
            <label class="block mb-2 font-medium text-sm text-gray-800">预览:</label>
            <pre 
              class="mt-2 p-3 bg-slate-50 border border-slate-200 rounded font-mono leading-6 text-sm"
              :style="{ 
                fontSize: tempFontSize + 'px',
                fontFamily: tempFontFamily 
              }"
            >{
  "success": true,
  "data": {
    "id": 123,
    "name": "示例"
  }
}</pre>
          </div>
        </div>
        <div class="flex justify-end gap-2 p-4 border-t border-gray-200">
          <GButton variant="secondary" @click="cancelFontSettings">取消</GButton>
          <GButton variant="secondary" @click="resetFontSettings">重置</GButton>
          <GButton variant="primary" @click="applyFontSettings">确定</GButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { RiArrowUpLine, RiArrowDownLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'
import GButton from '../../ui/basic/GButton.vue'
import GSelect from '../../ui/basic/GSelect.vue'
import GToolbar from '../../ui/display/GToolbar.vue'
import GSearchInput from '../../ui/form/GSearchInput.vue'
import { tryDecompressContent } from '../../../utils/httpRawFormatter'

// Props
const props = defineProps<{
  rawContent: string
  fontSettings?: {
    family: string
    size: number
    lineHeight: number
  }
}>()

// 响应式数据
const searchQuery = ref('')
const showLineNumbers = ref(true)
const showFontSettings = ref(false)
const currentMatch = ref(0)
const searchResults = ref<Array<{ start: number; end: number }>>([])
const contentElement = ref<HTMLElement>()

// 搜索选项 - 匹配GSearchInput的格式
const searchOptions = ref({
  regex: false,
  caseSensitive: false,
  wholeWord: false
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
const formattedContent = computed(() => {
  if (!props.rawContent) return ''
  
  // 分离Headers和Body
  const parts = props.rawContent.split('\r\n\r\n')
  if (parts.length < 2) return props.rawContent
  
  const headersPart = parts[0]
  let bodyPart = parts.slice(1).join('\r\n\r\n')
  
  if (!bodyPart) return headersPart
  
  // 提取Content-Type和Content-Encoding信息
  const headers = headersPart.toLowerCase()
  const contentTypeMatch = headers.match(/content-type:\s*([^\r\n]+)/)
  const contentEncodingMatch = headers.match(/content-encoding:\s*([^\r\n]+)/)
  
  const contentType = contentTypeMatch ? contentTypeMatch[1].trim() : ''
  const contentEncoding = contentEncodingMatch ? contentEncodingMatch[1].trim() : ''
  
  // 尝试gzip解压缩
  try {
    const decompressedBody = tryDecompressContent(bodyPart, contentType, contentEncoding)
    if (decompressedBody !== bodyPart) {
      console.log('✅ HttpPrettyView: gzip解压缩成功')
      bodyPart = decompressedBody
    }
  } catch (error) {
    console.warn('⚠️ HttpPrettyView: gzip解压缩失败:', error)
  }
  
  // 格式化Body部分
  let formattedBody = bodyPart
  try {
    // 尝试格式化 JSON
    const parsed = JSON.parse(bodyPart)
    formattedBody = JSON.stringify(parsed, null, 2)
  } catch {
    // 检查是否是 XML 并尝试简单格式化
    if (bodyPart.trim().startsWith('<')) {
      // 简单的XML格式化（添加换行）
      formattedBody = bodyPart.replace(/></g, '>\r\n<')
    }
    // 其他情况保持原样
  }
  
  return `${headersPart}\r\n\r\n${formattedBody}`
})

const formattedLines = computed(() => {
  return formattedContent.value.split('\n')
})

const highlightedContent = computed(() => {
  let content = escapeHtml(formattedContent.value)
  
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
  
  if (dpr > 2) {
    fontSize += 1
  } else if (dpr > 1.5) {
    fontSize += 0.5
  }
  
  return Math.round(fontSize)
}

function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// 更新搜索选项
const updateSearchOptions = (options: typeof searchOptions.value) => {
  searchOptions.value = { ...options }
  // 当选项变化时重新搜索
  if (searchQuery.value) {
    handleSearch(searchQuery.value, options)
  }
}

function handleSearch(query?: string, options?: typeof searchOptions.value) {
  const searchText = query || searchQuery.value
  if (!searchText) {
    searchResults.value = []
    currentMatch.value = 0
    return
  }
  
  const content = formattedContent.value
  const currentOptions = options || searchOptions.value
  const results: Array<{ start: number; end: number }> = []
  
  try {
    if (currentOptions.regex) {
      const flags = currentOptions.caseSensitive ? 'g' : 'gi'
      const regex = new RegExp(searchText, flags)
      let match
      
      while ((match = regex.exec(content)) !== null) {
        results.push({
          start: match.index,
          end: match.index + match[0].length
        })
        if (!regex.global) break
      }
    } else {
      const searchContent = currentOptions.caseSensitive ? content : content.toLowerCase()
      const searchQueryLower = currentOptions.caseSensitive ? searchText : searchText.toLowerCase()
      let index = 0
      
      while ((index = searchContent.indexOf(searchQueryLower, index)) !== -1) {
        results.push({
          start: index,
          end: index + searchText.length
        })
        index++
      }
    }
    
    searchResults.value = results
    currentMatch.value = 0
    
    if (results.length > 0) {
      scrollToMatch()
    }
  } catch (error) {
    searchResults.value = []
    currentMatch.value = 0
  }
}

function findNext() {
  if (searchResults.value.length === 0) return
  
  currentMatch.value = (currentMatch.value + 1) % searchResults.value.length
  scrollToMatch()
}

function findPrevious() {
  if (searchResults.value.length === 0) return
  
  currentMatch.value = currentMatch.value === 0 
    ? searchResults.value.length - 1 
    : currentMatch.value - 1
  
  scrollToMatch()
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
  
  localStorage.setItem('http-viewer-font-size', String(currentFontSize.value))
  localStorage.setItem('http-viewer-font-family', currentFontFamily.value)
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

function triggerFontSettings() {
  showFontSettings.value = true
}

// 监听搜索选项变化

// 组件挂载时加载保存的设置
onMounted(() => {
  const savedFontSize = localStorage.getItem('http-viewer-font-size')
  const savedFontFamily = localStorage.getItem('http-viewer-font-family')
  
  if (savedFontSize) {
    currentFontSize.value = parseInt(savedFontSize)
    tempFontSize.value = currentFontSize.value
  }
  
  if (savedFontFamily) {
    currentFontFamily.value = savedFontFamily
    tempFontFamily.value = currentFontFamily.value
  }
})

// 导出方法
defineExpose({
  triggerFontSettings
})
</script>

<style scoped>
.http-pretty-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem;
  border-bottom: 1px solid #e5e7eb;
  background: #f9fafb;
  gap: 0.5rem;
}

.search-controls {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
}

.search-input-wrapper {
  position: relative;
  width: 250px;
}

.search-input-wrapper svg {
  position: absolute;
  left: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  color: #9ca3af;
}

.search-input {
  width: 100%;
  padding: 0.5rem 0.5rem 0.5rem 2.25rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  font-size: 0.875rem;
  background: white;
}

.search-input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 1px #3b82f6;
}

.toolbar-btn {
  width: 2rem;
  height: 2rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.toolbar-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f3f4f6;
}

.toolbar-btn.active {
  color: #3b82f6;
  border-color: #3b82f6;
  background: #dbeafe;
}

.toolbar-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.search-status {
  font-size: 0.75rem;
  color: #6b7280;
  min-width: 40px;
}

.toolbar-controls {
  display: flex;
  gap: 0.25rem;
}

.search-settings {
  padding: 0.75rem;
  border-bottom: 1px solid #e5e7eb;
  background: #f3f4f6;
  display: flex;
  gap: 1rem;
}

.search-settings label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: #374151;
}

.content-wrapper {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.line-numbers {
  background: #f8fafc;
  border-right: 1px solid #e2e8f0;
  padding: 0.75rem 0.5rem;
  user-select: none;
  min-width: 50px;
  text-align: right;
  overflow: hidden;
}

.line-number {
  line-height: 1.5;
  color: #9ca3af;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
}

.content {
  flex: 1;
  margin: 0;
  padding: 0.75rem;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  overflow: auto;
  background: white;
  color: #374151;
}

.content.with-line-numbers {
  padding-left: 1rem;
}

/* 字体设置模态框 */
.font-settings-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-backdrop {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
}

.modal-content {
  position: relative;
  background: white;
  border-radius: 8px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  width: 400px;
  max-width: 90vw;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid #e5e7eb;
}

.modal-header h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.close-btn {
  width: 2rem;
  height: 2rem;
  border: none;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.modal-body {
  padding: 1rem;
}

.setting-group {
  margin-bottom: 1rem;
}

.setting-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
  color: #374151;
}

.slider {
  width: 100%;
  margin: 0.5rem 0;
}

.font-select {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  font-size: 0.875rem;
}

.preview-section {
  margin-top: 1rem;
}

.font-preview {
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  line-height: 1.5;
  font-size: 0.875rem;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 1rem;
  border-top: 1px solid #e5e7eb;
}

.btn {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn.primary {
  background: #3b82f6;
  color: white;
  border: 1px solid #3b82f6;
}

.btn.primary:hover {
  background: #2563eb;
  border-color: #2563eb;
}

.btn.secondary {
  background: white;
  color: #374151;
  border: 1px solid #d1d5db;
}

.btn.secondary:hover {
  background: #f3f4f6;
}

/* 搜索高亮样式 */
:deep(.search-highlight) {
  background-color: #fef3c7;
  border: 1px solid #f59e0b;
}

:deep(.search-highlight-current) {
  background-color: #fbbf24;
  border: 1px solid #d97706;
}
</style>