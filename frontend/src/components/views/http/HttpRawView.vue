<!--
  原始报文视图
  仅负责内容展示与搜索高亮，工具栏/搜索栏由 HttpMessageSection 统一承载
-->
<template>
  <div class="h-full flex overflow-hidden bg-white">
    <div
      v-if="showLineNumbers"
      class="bg-slate-50 border-r border-slate-200 p-3 select-none min-w-[60px] text-right overflow-hidden"
    >
      <div
        v-for="index in contentLines.length"
        :key="index"
        class="text-gray-400 font-mono"
        :style="{ fontSize: fontSize + 'px', lineHeight }"
      >
        {{ index }}
      </div>
    </div>
    <pre
      ref="contentElement"
      class="flex-1 m-0 p-3 font-mono whitespace-pre overflow-auto bg-white text-gray-800"
      :class="{ 'pl-4': showLineNumbers }"
      :style="{ fontSize: fontSize + 'px', fontFamily, lineHeight }"
      v-html="highlightedContent"
    ></pre>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { normalizeSearchOptions, useTextSearch, type TextSearchOptions } from './composables/useTextSearch'

interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

interface Props {
  content: string
  fontSettings?: FontSettings
  showLineNumbers?: boolean
  searchQuery?: string
  searchOptions?: TextSearchOptions
}

const props = withDefaults(defineProps<Props>(), {
  showLineNumbers: true,
  searchQuery: ''
})

const emit = defineEmits<{
  'search-results': [payload: { count: number; currentIndex: number }]
}>()

const fontSize = computed(() => props.fontSettings?.size ?? 13)
const fontFamily = computed(() => props.fontSettings?.family ?? 'JetBrains Mono, Monaco, Consolas, monospace')
const lineHeight = computed(() => props.fontSettings?.lineHeight ?? 1.4)
const contentLines = computed(() => (props.content ? props.content.split('\n') : []))

const optionsRef = ref<TextSearchOptions>(normalizeSearchOptions(props.searchOptions))

const {
  searchQuery: query,
  searchResults,
  currentMatch,
  contentElement,
  highlightedContent,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(
  () => props.content || '',
  optionsRef,
  { fallbackToPlainOnRegexError: true, advanceOnEmptyRegexMatch: true }
)

watch(() => props.searchOptions, (options) => {
  if (!options) return
  optionsRef.value = normalizeSearchOptions(options)
  if (query.value) handleSearch()
}, { deep: true })

watch(() => props.searchQuery, (value) => {
  query.value = value ?? ''
  handleSearch()
}, { immediate: true })

watch(() => props.content, () => {
  if (query.value) handleSearch()
})

watch([searchResults, currentMatch], () => {
  emit('search-results', {
    count: searchResults.value.length,
    currentIndex: currentMatch.value
  })
}, { immediate: true })

defineExpose({ findNext, findPrevious })
</script>

<style scoped src="./HttpRawView.styles.css"></style>
