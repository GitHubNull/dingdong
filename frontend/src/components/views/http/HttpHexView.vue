<!--
  十六进制视图
  仅负责十六进制内容展示与搜索高亮，工具栏/搜索栏由 HttpMessageSection 统一承载
-->
<template>
  <div class="http-hex-view">
    <div class="line-numbers" v-if="showLineNumbers">
      <div
        v-for="(line, index) in hexLines"
        :key="line + index"
        class="line-number"
        :style="{ fontSize: fontSize + 'px' }"
      >
        {{ formatAddress(index * 16) }}
      </div>
    </div>
    <pre
      ref="contentElement"
      class="content"
      :class="{ 'with-line-numbers': showLineNumbers }"
      :style="{ fontSize: fontSize + 'px', fontFamily }"
      v-html="highlightedContent"
    ></pre>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatHexAddress as formatAddress, toHexDump } from './composables/useHexDump'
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

const hexMessage = computed(() => toHexDump(props.content))
const hexLines = computed(() => hexMessage.value.split('\n'))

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
} = useTextSearch(() => hexMessage.value, optionsRef)

watch(() => props.searchOptions, (options) => {
  if (!options) return
  optionsRef.value = normalizeSearchOptions(options)
  if (query.value) handleSearch()
}, { deep: true })

watch(() => props.searchQuery, (value) => {
  query.value = value ?? ''
  handleSearch()
}, { immediate: true })

watch(hexMessage, () => {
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

<style scoped src="./HttpHexView.styles.css"></style>
