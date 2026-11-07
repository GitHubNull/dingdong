<template>
  <div class="editor-section">
    <label class="section-label">{{ label }}</label>
    <div class="body-editor">
      <div v-if="showSearch && searchQuery" class="search-editor">
        <SearchHighlighter
          ref="highlighter"
          :content="modelValue"
          :search-query="searchQuery"
          :search-options="searchOptions"
          :current-match-index="currentMatchIndex"
          @matches-found="onMatchesFound"
          @match-index-changed="onMatchIndexChanged"
        />
      </div>
      <MonacoEditor
        v-else
        :value="modelValue"
        :language="language"
        :height="300"
        @update:value="onBodyChange"
        @change="onBodyChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import MonacoEditor from '../common/MonacoEditor.vue'
import SearchHighlighter from './SearchHighlighter.vue'
import type { SearchOptions } from './MessageSearchBox.vue'

interface Props {
  modelValue: string
  label: string
  contentType: string
  showSearch: boolean
  searchQuery: string
  searchOptions: SearchOptions
  currentMatchIndex: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'matches-found': [matches: number]
  'match-index-changed': [index: number]
}>()

const highlighter = ref<InstanceType<typeof SearchHighlighter>>()

const language = computed(() => {
  const contentType = props.contentType || ''
  if (contentType.includes('json')) return 'json'
  if (contentType.includes('xml')) return 'xml'
  if (contentType.includes('html')) return 'html'
  return 'plaintext'
})

const onBodyChange = (value: string) => {
  emit('update:modelValue', value)
}

const onMatchesFound = (matches: number) => {
  emit('matches-found', matches)
}

const onMatchIndexChanged = (index: number) => {
  emit('match-index-changed', index)
}

const navigateToNext = () => {
  highlighter.value?.navigateToNext()
}

const navigateToPrevious = () => {
  highlighter.value?.navigateToPrevious()
}

const resetSearch = () => {
  highlighter.value?.resetSearch()
}

defineExpose({
  navigateToNext,
  navigateToPrevious,
  resetSearch
})
</script>

<style scoped src="./InterceptBodyEditor.styles.css"></style>
