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
import { ref, computed, watch } from 'vue'
import { RiSearchLine, RiArrowUpLine, RiArrowDownLine, RiSettingsLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'
import { formatHexAddress as formatAddress, toHexDump } from './composables/useHexDump'
import { useTextSearch } from './composables/useTextSearch'
import { useFontSettings } from './composables/useFontSettings'

// Props
const props = defineProps<{
  content: string
}>()

// 响应式数据
const showSearchSettings = ref(false)
const showLineNumbers = ref(true)

// 搜索选项
const searchOptions = ref({
  caseSensitive: false,
  autoScroll: true
})

// 计算属性
const hexMessage = computed(() => toHexDump(props.content))
const hexLines = computed(() => hexMessage.value.split('\n'))

const {
  searchQuery,
  searchResults,
  currentMatch,
  contentElement,
  highlightedContent,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(() => hexMessage.value, searchOptions)

// 字体设置
const {
  showFontSettings,
  currentFontSize,
  currentFontFamily,
  tempFontSize,
  tempFontFamily,
  applyFontSettings,
  cancelFontSettings,
  resetFontSettings,
  triggerFontSettings
} = useFontSettings({
  usePropFallback: false,
  persist: true,
  loadPersisted: true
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

<style scoped src="./HttpHexView.styles.css"></style>