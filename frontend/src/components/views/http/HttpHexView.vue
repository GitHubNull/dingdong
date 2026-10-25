<template>
  <div class="http-hex-view">
    <div class="toolbar">
      <div class="search-controls">
        <div class="search-input-wrapper">
          <RiSearchLine size="14" class="search-input-icon" />
          <input 
            v-model="searchQuery" 
            placeholder="搜索内容..."
            class="search-input"
            @input="handleSearch"
            @keyup.enter="findNext"
          />
        </div>
        <button 
          class="toolbar-btn"
          @click="findPrevious" 
          :disabled="!searchResults.length"
          title="上一个"
        >
          <RiArrowUpLine size="16" />
        </button>
        <button 
          class="toolbar-btn"
          @click="findNext" 
          :disabled="!searchResults.length"
          title="下一个"
        >
          <RiArrowDownLine size="16" />
        </button>
        <span v-if="searchQuery" class="search-status">
          {{ currentMatch + 1 }}/{{ searchResults.length }}
        </span>
        <button 
          class="toolbar-btn"
          @click="showSearchSettings = !showSearchSettings"
          title="搜索设置"
        >
          <RiSettingsLine size="16" />
        </button>
      </div>
      <div class="toolbar-controls">
        <button 
          class="toolbar-btn"
          @click="showLineNumbers = !showLineNumbers"
          :class="{ 'active': showLineNumbers }"
          title="显示/隐藏行号"
        >
          <RiListOrdered size="16" />
        </button>
        <button 
          class="toolbar-btn"
          @click="showFontSettings = true"
          title="字体设置"
        >
          <RiQuillPenLine size="16" />
        </button>
      </div>
    </div>

    <!-- 搜索设置面板 -->
    <div v-if="showSearchSettings" class="search-settings">
      <label>
        <input v-model="searchOptions.caseSensitive" type="checkbox" />
        区分大小写
      </label>
      <label>
        <input v-model="searchOptions.autoScroll" type="checkbox" />
        自动滚动到匹配位置
      </label>
    </div>

    <!-- 十六进制内容显示 -->
    <div class="content-wrapper">
      <div class="line-numbers" v-if="showLineNumbers">
        <div
          v-for="(line, index) in hexLines"
          :key="line + index"
          class="line-number"
          :style="{ fontSize: currentFontSize + 'px' }"
        >
          {{ formatAddress(index * 16) }}
        </div>
      </div>
      <pre 
        ref="contentElement"
        class="content" 
        :class="{ 'with-line-numbers': showLineNumbers }"
        :style="{ 
          fontSize: currentFontSize + 'px',
          fontFamily: currentFontFamily 
        }"
        v-html="highlightedContent"
      ></pre>
    </div>

    <!-- 字体设置对话框 -->
    <div v-if="showFontSettings" class="font-settings-modal">
      <div class="modal-backdrop" @click="showFontSettings = false"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h3>字体设置</h3>
          <button class="close-btn" @click="showFontSettings = false" title="关闭" aria-label="关闭">
            <RiCloseLine size="16" />
          </button>
        </div>
        <div class="modal-body">
          <div class="setting-group">
            <label>字体大小: {{ tempFontSize }}px</label>
            <input 
              type="range"
              v-model="tempFontSize" 
              min="12" 
              max="48" 
              step="1"
              class="slider"
            />
          </div>
          <div class="setting-group">
            <label>字体族:</label>
            <select v-model="tempFontFamily" class="font-select">
              <option value="Monaco, Menlo, 'Ubuntu Mono', monospace">Monaco</option>
              <option value="Consolas, 'Courier New', monospace">Consolas</option>
              <option value="'Source Code Pro', monospace">Source Code Pro</option>
              <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
            </select>
          </div>
          <div class="preview-section">
            <label>预览:</label>
            <pre 
              class="font-preview"
              :style="{ 
                fontSize: tempFontSize + 'px',
                fontFamily: tempFontFamily 
              }"
            >47 45 54 20 2F 61 70 69 | GET /api
48 54 54 50 2F 31 2E 31 | HTTP/1.1</pre>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn secondary" @click="cancelFontSettings">取消</button>
          <button class="btn secondary" @click="resetFontSettings">重置</button>
          <button class="btn primary" @click="applyFontSettings">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { RiSearchLine, RiArrowUpLine, RiArrowDownLine, RiSettingsLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'

// Props
const props = defineProps<{
  content: string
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
  caseSensitive: false,
  autoScroll: true
})

// 字体设置
const currentFontSize = ref(getResponsiveFontSize())
const currentFontFamily = ref('Monaco, Menlo, "Ubuntu Mono", monospace')
const tempFontSize = ref(currentFontSize.value)
const tempFontFamily = ref(currentFontFamily.value)

// 计算属性
const hexMessage = computed(() => {
  // 将原始报文转换为十六进制
  const bytes = new TextEncoder().encode(props.content)
  let result = ''
  
  for (let i = 0; i < bytes.length; i += 16) {
    let hex = ''
    let ascii = ''
    
    // 处理一行的16个字节
    for (let j = 0; j < 16; j++) {
      if (i + j < bytes.length) {
        const byte = bytes[i + j]
        hex += byte.toString(16).padStart(2, '0').toUpperCase() + ' '
        ascii += (byte >= 32 && byte <= 126) ? String.fromCharCode(byte) : '.'
      } else {
        hex += '   ' // 3个空格补齐
        ascii += ' '
      }
    }
    
    result += `${hex.padEnd(48, ' ')} | ${ascii}\n`
  }
  
  return result.trim()
})

const hexLines = computed(() => {
  return hexMessage.value.split('\n')
})

const highlightedContent = computed(() => {
  let content = escapeHtml(hexMessage.value)
  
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

function formatAddress(address: number): string {
  return address.toString(16).padStart(8, '0').toUpperCase()
}

function handleSearch() {
  if (!searchQuery.value) {
    searchResults.value = []
    currentMatch.value = 0
    return
  }
  
  const content = hexMessage.value
  const query = searchQuery.value
  const results: Array<{ start: number; end: number }> = []
  
  const searchText = searchOptions.value.caseSensitive ? content : content.toLowerCase()
  const searchQueryLower = searchOptions.value.caseSensitive ? query : query.toLowerCase()
  let index = 0
  
  while ((index = searchText.indexOf(searchQueryLower, index)) !== -1) {
    results.push({
      start: index,
      end: index + query.length
    })
    index++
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
watch(() => searchOptions.value, () => {
  if (searchQuery.value) {
    handleSearch()
  }
}, { deep: true })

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
.http-hex-view {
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

.search-input-icon {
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
  min-width: 80px;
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
  white-space: pre;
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