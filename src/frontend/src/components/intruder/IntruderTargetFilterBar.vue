<template>
  <div class="target-filter">
    <GInput
      v-model="search"
      size="sm"
      clearable
      :placeholder="t('intruder.filterBar.searchPlaceholder')"
      class="search"
    />
    <GSelect
      :model-value="modelValue.method"
      size="small"
      :options="methodOptions"
      class="method"
      @update:model-value="update('method', String($event))"
    />
    <GInput v-model="host" size="sm" :placeholder="t('intruder.filterBar.host')" class="host" />
    <GInput v-model="status" size="sm" :placeholder="t('intruder.filterBar.status')" class="status" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed } from 'vue'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import type { IntruderTargetFilterState } from './intruderFormat'

const props = defineProps<{ modelValue: IntruderTargetFilterState }>()
const emit = defineEmits<{
  'update:modelValue': [value: IntruderTargetFilterState]
}>()

const methodOptions = [
  { value: '', label: t('intruder.filterBar.allMethods') },
  { value: 'GET', label: 'GET' },
  { value: 'POST', label: 'POST' },
  { value: 'PUT', label: 'PUT' },
  { value: 'PATCH', label: 'PATCH' },
  { value: 'DELETE', label: 'DELETE' },
  { value: 'HEAD', label: 'HEAD' },
  { value: 'OPTIONS', label: 'OPTIONS' }
]

function update<K extends keyof IntruderTargetFilterState>(
  key: K,
  value: IntruderTargetFilterState[K]
): void {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

const search = computed({
  get: () => props.modelValue.search,
  set: (value: string) => update('search', value)
})
const host = computed({
  get: () => props.modelValue.host,
  set: (value: string) => update('host', value)
})
const status = computed({
  get: () => props.modelValue.statusCode,
  set: (value: string) => update('statusCode', value)
})
</script>

<style scoped>
.target-filter {
  @apply flex items-center gap-1 px-1.5 py-1 border-b border-gray-200 bg-white shrink-0 overflow-x-auto;
}

.search {
  @apply flex-1 min-w-[80px];
}

.method {
  @apply w-[84px] shrink-0;
}

.method :deep(.g-select) {
  @apply text-xs;
}

.host {
  @apply w-[90px] shrink-0;
}

.status {
  @apply w-[72px] shrink-0;
}
</style>
