<template>
  <GModal
    :model-value="modelValue"
    :title="t('target.scopeImport.title')"
    size="small"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="mode-body">
      <p class="mode-summary">{{ t('target.scopeImport.summary', { count }) }}</p>
      <p class="mode-item">{{ t('target.scopeImport.mergeHint') }}</p>
      <p class="mode-item">{{ t('target.scopeImport.replaceHint') }}</p>
    </div>
    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('target.scopeImport.cancel') }}
      </GButton>
      <GButton variant="warning" size="sm" @click="choose('replace')">
        {{ t('target.scopeImport.replace') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="choose('merge')">
        {{ t('target.scopeImport.merge') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

defineProps<{ modelValue: boolean; count: number }>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  select: [mode: 'merge' | 'replace']
}>()

const { t } = useI18n()

function choose(mode: 'merge' | 'replace'): void {
  emit('update:modelValue', false)
  emit('select', mode)
}
</script>

<style scoped>
.mode-body {
  @apply flex flex-col gap-1.5;
}

.mode-summary {
  @apply m-0 text-xs font-medium text-gray-700;
}

.mode-item {
  @apply m-0 text-[11px] leading-5 text-gray-500;
}
</style>
