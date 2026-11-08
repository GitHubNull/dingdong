<template>
  <div class="response-editor">
    <div class="editor-section">
      <label class="section-label">{{ t('proxy.intercept.respTab.statusCode') }}</label>
      <div class="status-editor">
        <input
          v-model.number="statusCode"
          type="number"
          class="status-input"
          placeholder="200"
          min="100"
          max="599"
        />
        <input 
          v-model="status" 
          type="text" 
          class="status-text-input" 
          placeholder="OK"
        />
      </div>
    </div>

    <InterceptHeadersEditor
      :label="t('proxy.intercept.respTab.respHeaders')"
      :headers="response.headers"
      :header-keys="headerKeys"
      @add="emit('add-header')"
      @remove="emit('remove-header', $event)"
      @rename="onRenameHeader"
      @update-value="onUpdateHeaderValue"
      @update-key="onUpdateHeaderKey"
    />

    <InterceptBodyEditor
      ref="bodyEditor"
      v-model="body"
      :label="t('proxy.intercept.respTab.respBody')"
      :content-type="response.headers['Content-Type'] || ''"
      :show-search="showSearch"
      :search-query="searchQuery"
      :search-options="searchOptions"
      :current-match-index="currentMatchIndex"
      @matches-found="onMatchesFound"
      @match-index-changed="onMatchIndexChanged"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'

const { t } = useI18n()
import InterceptHeadersEditor from './InterceptHeadersEditor.vue'
import InterceptBodyEditor from './InterceptBodyEditor.vue'
import type { SearchOptions } from './MessageSearchBox.vue'
import type { EditableResponseData } from './composables/useInterceptEditor'

interface Props {
  response: EditableResponseData
  headerKeys: Record<string, string>
  showSearch: boolean
  searchQuery: string
  searchOptions: SearchOptions
  currentMatchIndex: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:status-code': [value: number | string]
  'update:status': [value: string]
  'update:body': [value: string]
  'add-header': []
  'remove-header': [key: string]
  'rename-header': [oldKey: string, newKey: string]
  'update-header-value': [key: string, value: string]
  'update-header-key': [key: string, value: string]
  'matches-found': [matches: number]
  'match-index-changed': [index: number]
}>()

const statusCode = computed<number | string>({
  get: () => props.response.statusCode,
  set: (value: number | string) => emit('update:status-code', value)
})

const status = computed({
  get: () => props.response.status,
  set: (value: string) => emit('update:status', value)
})

const body = computed({
  get: () => props.response.body,
  set: (value: string) => emit('update:body', value)
})

const bodyEditor = ref<InstanceType<typeof InterceptBodyEditor>>()

const onRenameHeader = (oldKey: string, newKey: string) => {
  emit('rename-header', oldKey, newKey)
}

const onUpdateHeaderValue = (key: string, value: string) => {
  emit('update-header-value', key, value)
}

const onUpdateHeaderKey = (key: string, value: string) => {
  emit('update-header-key', key, value)
}

const onMatchesFound = (matches: number) => {
  emit('matches-found', matches)
}

const onMatchIndexChanged = (index: number) => {
  emit('match-index-changed', index)
}

defineExpose({
  navigateToNext: () => bodyEditor.value?.navigateToNext(),
  navigateToPrevious: () => bodyEditor.value?.navigateToPrevious(),
  resetSearch: () => bodyEditor.value?.resetSearch()
})
</script>

<style scoped src="./InterceptResponseTab.styles.css"></style>
