<template>
  <GModal
    :model-value="modelValue"
    :title="t('common.project.confirm.openTitle')"
    size="small"
    :mask-closable="!busy"
    :close-on-escape="!busy"
    @update:model-value="handleUpdate"
  >
    <div class="confirm-body">
      <p>{{ t('common.project.confirm.openMessage') }}</p>
      <code class="confirm-path" :title="path">{{ path }}</code>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <GButton variant="secondary" :disabled="busy" @click="close">
          {{ t('common.project.confirm.cancel') }}
        </GButton>
        <GButton variant="primary" :loading="busy" @click="emit('confirm')">
          {{ t('common.project.confirm.switch') }}
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from '@/components/ui/basic/GButton.vue'
import GModal from '@/components/ui/feedback/GModal.vue'

const props = defineProps<{
  modelValue: boolean
  busy: boolean
  path: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: []
}>()

const { t } = useI18n()

function handleUpdate(value: boolean): void {
  if (!value) close()
}

function close(): void {
  if (props.busy) return
  emit('update:modelValue', false)
}
</script>

<style scoped>
.confirm-body {
  @apply flex flex-col gap-3 text-sm text-gray-700;
}

.confirm-path {
  @apply break-all rounded bg-gray-50 px-2 py-1 text-xs text-gray-600;
}

.dialog-footer {
  @apply flex justify-end gap-2;
}
</style>
