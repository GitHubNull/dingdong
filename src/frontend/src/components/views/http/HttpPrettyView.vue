<!--
  美化报文视图
  由 CodeMirror 编辑器承载展示、搜索与编辑；工具栏/搜索栏由 HttpMessageSection 统一承载
-->
<template>
  <HttpTextEditorView
    ref="editorRef"
    :content="formattedContent"
    :editable="editable"
    :show-line-numbers="showLineNumbers"
    :soft-wrap="softWrap"
    :show-eol="showEol"
    :font-settings="fontSettings"
    :search-query="searchQuery"
    :search-options="searchOptions"
    @search-results="emit('search-results', $event)"
    @update-text="emit('update-text', $event)"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import HttpTextEditorView from './HttpTextEditorView.vue'
import { usePrettyContent } from './composables/usePrettyContent'
import type { TextSearchOptions } from './composables/useTextSearch'

interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

interface Props {
  rawContent: string
  fontSettings?: FontSettings
  showLineNumbers?: boolean
  softWrap?: boolean
  showEol?: boolean
  editable?: boolean
  searchQuery?: string
  searchOptions?: TextSearchOptions
}

const props = withDefaults(defineProps<Props>(), {
  showLineNumbers: true,
  softWrap: true,
  showEol: false,
  editable: false,
  searchQuery: ''
})

const emit = defineEmits<{
  'search-results': [payload: { count: number; currentIndex: number }]
  'update-text': [text: string]
}>()

const { formattedContent } = usePrettyContent(() => props.rawContent)

const editorRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

defineExpose({
  findNext: () => editorRef.value?.findNext(),
  findPrevious: () => editorRef.value?.findPrevious()
})
</script>
