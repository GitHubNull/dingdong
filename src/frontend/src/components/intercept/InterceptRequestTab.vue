<template>
  <div class="request-editor">
    <div class="editor-section">
      <label class="section-label">{{ t('proxy.intercept.reqTab.methodUrl') }}</label>
      <div class="method-url-editor">
        <select v-model="method" class="method-select">
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="DELETE">DELETE</option>
          <option value="PATCH">PATCH</option>
          <option value="HEAD">HEAD</option>
          <option value="OPTIONS">OPTIONS</option>
        </select>
        <input 
          v-model="url" 
          type="text" 
          class="url-input" 
          :placeholder="t('proxy.intercept.reqTab.urlPlaceholder')"
        />
      </div>
    </div>

    <InterceptHeadersEditor
      :label="t('proxy.intercept.reqTab.reqHeaders')"
      :headers="request.headers"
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
      :label="t('proxy.intercept.reqTab.reqBody')"
      :content-type="request.headers['Content-Type'] || ''"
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
import type { EditableRequestData } from './composables/useInterceptEditor'

interface Props {
  request: EditableRequestData
  headerKeys: Record<string, string>
  showSearch: boolean
  searchQuery: string
  searchOptions: SearchOptions
  currentMatchIndex: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:method': [value: string]
  'update:url': [value: string]
  'update:body': [value: string]
  'add-header': []
  'remove-header': [key: string]
  'rename-header': [oldKey: string, newKey: string]
  'update-header-value': [key: string, value: string]
  'update-header-key': [key: string, value: string]
  'matches-found': [matches: number]
  'match-index-changed': [index: number]
}>()

const method = computed({
  get: () => props.request.method,
  set: (value: string) => emit('update:method', value)
})

const url = computed({
  get: () => props.request.url,
  set: (value: string) => emit('update:url', value)
})

const body = computed({
  get: () => props.request.body,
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

<style scoped src="./InterceptRequestTab.styles.css"></style>
