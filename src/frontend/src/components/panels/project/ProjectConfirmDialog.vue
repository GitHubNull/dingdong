<template>
  <GModal
    :model-value="modelValue"
    :title="t('common.project.confirm.openTitle')"
    size="small"
    compact
    :mask-closable="!busy"
    :close-on-escape="!busy"
    @update:model-value="handleUpdate"
  >
    <div class="confirm-body">
      <p class="confirm-message">{{ t('common.project.confirm.openMessage') }}</p>
      <ProjectMetaCard :peek="peek" :loading="peekLoading" />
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
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { apiService } from '@/services/api'
import type { ProjectFilePeek } from '@/services/api/projectTypes'

import ProjectMetaCard from './ProjectMetaCard.vue'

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

const peek = ref<ProjectFilePeek | null>(null)
const peekLoading = ref(false)
let peekSeq = 0

watch(
  () => [props.modelValue, props.path] as const,
  ([visible, path]) => {
    if (!visible || !path) return
    const seq = ++peekSeq
    peekLoading.value = true
    peek.value = null
    apiService
      .peekProjectFile(path)
      .then((result) => {
        if (seq === peekSeq) peek.value = result
      })
      .catch(() => {
        if (seq === peekSeq) peek.value = null
      })
      .finally(() => {
        if (seq === peekSeq) peekLoading.value = false
      })
  },
  { immediate: true }
)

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
  @apply flex flex-col gap-2 text-sm text-gray-700;
}

.confirm-message {
  @apply text-[13px];
}

.dialog-footer {
  @apply flex justify-end gap-2;
}
</style>
