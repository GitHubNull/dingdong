<template>
  <GModal
    :model-value="modelValue"
    :title="t('authz.importMode.title')"
    size="small"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="mode-list">
      <p class="mode-item">{{ t('authz.importMode.merge') }}</p>
      <p class="mode-item">{{ t('authz.importMode.replace') }}</p>
    </div>
    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('authz.importMode.cancel') }}
      </GButton>
      <GButton variant="warning" size="sm" @click="choose('replace')">
        {{ t('authz.importMode.replace') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="choose('merge')">
        {{ t('authz.importMode.merge') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

defineProps<{ modelValue: boolean }>()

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
.mode-list {
  @apply flex flex-col gap-1;
}

.mode-item {
  @apply text-[11px] text-gray-500;
}
</style>
