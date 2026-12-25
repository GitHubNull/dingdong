<template>
  <div class="payload-editor">
    <div class="row">
      <label class="field-label">{{ t('authz.payload.location') }}</label>
      <GSelect
        :model-value="payload.location"
        :options="locationOptions"
        class="location-select"
        @update:model-value="updateLocation($event)"
      />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.payload.key') }}</label>
      <GInput
        :model-value="payload.key"
        :placeholder="t('authz.payload.keyPlaceholder')"
        @update:model-value="updateKey($event)"
      />
    </div>
    <div class="row column">
      <label class="field-label">{{ t('authz.payload.values') }}</label>
      <GTextarea
        class="values-input"
        :rows="4"
        :placeholder="t('authz.payload.valuesPlaceholder')"
        :model-value="valuesText"
        @update:model-value="updateValues"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import type { AuthzIdPayload } from '@/services/api'

const props = defineProps<{ payload: AuthzIdPayload }>()
const emit = defineEmits<{ 'update:payload': [value: AuthzIdPayload] }>()

const { t } = useI18n()
const payload = computed(() => props.payload)
const valuesText = computed(() => props.payload.values.join('\n'))

const locationOptions = computed(() => [
  { value: 'query', label: t('authz.payload.locationQuery') },
  { value: 'jsonBody', label: t('authz.payload.locationJsonBody') },
  { value: 'form', label: t('authz.payload.locationForm') },
  { value: 'header', label: t('authz.payload.locationHeader') }
])

function updateLocation(value: string | number): void {
  value = String(value)
  emit('update:payload', {
    ...props.payload,
    location: value as AuthzIdPayload['location']
  })
}

function updateKey(value: string): void {
  emit('update:payload', { ...props.payload, key: value })
}

function updateValues(text: string): void {
  const values = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  emit('update:payload', { ...props.payload, values })
}
</script>

<style scoped>
.payload-editor {
  @apply flex flex-col gap-2;
}

.row {
  @apply flex items-center gap-2;
}

.row.column {
  @apply flex-col items-start;
}

.field-label {
  @apply w-16 shrink-0 text-[11px] text-gray-500;
}

.location-select {
  @apply w-40;
}

.values-input {
  @apply w-full rounded border border-gray-200 px-2 py-1 font-mono text-[11px] text-gray-700;
}
</style>
