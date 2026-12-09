<!--
  报文文本编辑器（原始/美化视图共用）
  CodeMirror 承载编辑、搜索高亮、行号复制与换行符标记
-->
<template>
  <div class="http-text-editor" :style="editorStyle">
    <div ref="host" class="cm-host"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DEFAULT_CODE_FONT_FAMILY } from '@/stores/codeFontModel'
import { useHttpMessageEditor, type SearchResultsPayload } from './composables/useHttpMessageEditor'
import type { TextSearchConfig, TextSearchOptions } from './composables/useTextSearch'

interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

interface Props {
  content: string
  editable?: boolean
  showLineNumbers?: boolean
  softWrap?: boolean
  showEol?: boolean
  fontSettings?: FontSettings
  searchQuery?: string
  searchOptions?: TextSearchOptions
  searchConfig?: TextSearchConfig
}

const props = withDefaults(defineProps<Props>(), {
  editable: false,
  showLineNumbers: true,
  softWrap: true,
  showEol: false,
  searchQuery: ''
})

const emit = defineEmits<{
  'search-results': [payload: SearchResultsPayload]
  'update-text': [text: string]
}>()

const { t } = useI18n()
const host = ref<HTMLDivElement | null>(null)

const { findNext, findPrevious } = useHttpMessageEditor({
  host,
  content: () => props.content,
  editable: () => props.editable,
  showLineNumbers: () => props.showLineNumbers,
  softWrap: () => props.softWrap,
  showEol: () => props.showEol,
  searchQuery: () => props.searchQuery,
  searchOptions: () => props.searchOptions,
  searchConfig: props.searchConfig,
  copyLineLabel: () => t('repeater.msgSection.copyLine'),
  onSearchResults: payload => emit('search-results', payload),
  onUpdateText: text => emit('update-text', text)
})

const editorStyle = computed<Record<string, string>>(() => ({
  '--http-editor-font-family': props.fontSettings?.family ?? DEFAULT_CODE_FONT_FAMILY,
  '--http-editor-font-size': `${props.fontSettings?.size ?? 13}px`,
  '--http-editor-line-height': String(props.fontSettings?.lineHeight ?? 1.4)
}))

defineExpose({
  findNext: () => findNext(),
  findPrevious: () => findPrevious()
})
</script>

<style src="./HttpTextEditorView.styles.css"></style>
