<template>
  <div class="header-row">
    <input
      v-model="keyDraft"
      type="text"
      class="header-key"
      :placeholder="t('proxy.intercept.headers.namePlaceholder')"
      @blur="onKeyBlur"
      @keydown="onDeleteLine"
    />
    <input 
      v-model="headerValue" 
      type="text" 
      class="header-value" 
      :placeholder="t('proxy.intercept.headers.valuePlaceholder')"
      @keydown="onDeleteLine"
    />
    <button @click="$emit('remove')" class="delete-header-btn">
      <RiDeleteBinLine size="16" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

const { t } = useI18n()
import { RiDeleteBinLine } from '@remixicon/vue'
import { isDeleteLineShortcut } from '@/utils/deleteLine'

interface Props {
  headerKey: string
  headerValue: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:draft': [value: string]
  'update:value': [value: string]
  rename: [newKey: string]
  remove: []
}>()

const keyDraft = computed({
  get: () => props.headerKey,
  set: (value: string) => emit('update:draft', value)
})

const headerValue = computed({
  get: () => props.headerValue,
  set: (value: string) => emit('update:value', value)
})

let removedByShortcut = false

const onDeleteLine = (event: KeyboardEvent) => {
  if (!isDeleteLineShortcut(event)) return
  event.preventDefault()
  removedByShortcut = true
  emit('remove')
}

const onKeyBlur = (event: FocusEvent) => {
  if (removedByShortcut) {
    removedByShortcut = false
    return
  }
  emit('rename', (event.target as HTMLInputElement).value)
}
</script>

<style scoped src="./InterceptHeaderRow.styles.css"></style>
