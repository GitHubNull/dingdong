<template>
  <div class="header-row">
    <input
      v-model="keyDraft"
      type="text"
      class="header-key"
      placeholder="Header名称"
      @blur="onKeyBlur"
    />
    <input 
      v-model="headerValue" 
      type="text" 
      class="header-value" 
      placeholder="Header值"
    />
    <button @click="$emit('remove')" class="delete-header-btn">
      <RiDeleteBinLine size="16" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RiDeleteBinLine } from '@remixicon/vue'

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

const onKeyBlur = (event: FocusEvent) => {
  emit('rename', (event.target as HTMLInputElement).value)
}
</script>

<style scoped src="./InterceptHeaderRow.styles.css"></style>
