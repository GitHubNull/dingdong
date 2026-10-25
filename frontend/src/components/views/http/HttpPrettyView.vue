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
import { ref } from 'vue'
import { RiArrowUpLine, RiArrowDownLine, RiListOrdered, RiQuillPenLine, RiCloseLine } from '@remixicon/vue'
import GButton from '../../ui/basic/GButton.vue'
import GSelect from '../../ui/basic/GSelect.vue'
import GToolbar from '../../ui/display/GToolbar.vue'
import GSearchInput from '../../ui/form/GSearchInput.vue'
import { usePrettyContent } from './composables/usePrettyContent'
import { useTextSearch } from './composables/useTextSearch'
import { useFontSettings } from './composables/useFontSettings'

// Props
const props = defineProps<{
  rawContent: string
  fontSettings?: {
    family: string
    size: number
    lineHeight: number
  }
}>()

// 美化内容：headers/body 拆分、gzip 解压、JSON/XML 格式化
const { formattedContent, formattedLines } = usePrettyContent(() => props.rawContent)

// 搜索选项 - 匹配 GSearchInput 的格式
const searchOptions = ref({
  regex: false,
  caseSensitive: false,
  wholeWord: false
})
const showLineNumbers = ref(true)

const {
  searchQuery,
  searchResults,
  currentMatch,
  contentElement,
  highlightedContent,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(() => formattedContent.value, searchOptions)

// 字体设置 - 优先使用传入的设置，否则使用默认值，并持久化到 localStorage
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
  persist: true,
  loadPersisted: true
})

// 更新搜索选项
const updateSearchOptions = (options: typeof searchOptions.value) => {
  searchOptions.value = { ...options }
  // 当选项变化时重新搜索
  if (searchQuery.value) {
    handleSearch(searchQuery.value, options)
  }
}

// 导出方法
defineExpose({
  triggerFontSettings
})
</script>

<style scoped src="./HttpPrettyView.styles.css"></style>