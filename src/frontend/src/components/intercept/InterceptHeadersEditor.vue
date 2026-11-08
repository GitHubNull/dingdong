<template>
  <div class="editor-section">
    <label class="section-label">{{ label }}</label>
    <div class="headers-editor">
      <InterceptHeaderRow
        v-for="key in Object.keys(headers)"
        :key="key"
        :header-key="headerKeys[key]"
        :header-value="headers[key]"
        @update:draft="emit('update-key', key, $event)"
        @update:value="emit('update-value', key, $event)"
        @rename="emit('rename', key, $event)"
        @remove="emit('remove', key)"
      />
      <button @click="$emit('add')" class="add-header-btn">
        <RiAddLine size="16" class="mr-1" />
        {{ t('proxy.intercept.headers.addHeader') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiAddLine } from '@remixicon/vue'

const { t } = useI18n()
import InterceptHeaderRow from './InterceptHeaderRow.vue'

interface Props {
  label: string
  headers: Record<string, string>
  headerKeys: Record<string, string>
}

defineProps<Props>()

const emit = defineEmits<{
  add: []
  remove: [key: string]
  rename: [oldKey: string, newKey: string]
  'update-value': [key: string, value: string]
  'update-key': [key: string, value: string]
}>()
</script>

<style scoped src="./InterceptHeadersEditor.styles.css"></style>
