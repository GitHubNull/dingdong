<template>
  <GModal
    :model-value="modelValue"
    :title="t('layout.status.listener.title')"
    size="medium"
    :closable="!saving"
    :mask-closable="!saving"
    :close-on-escape="!saving"
    @update:model-value="handleModelUpdate"
  >
    <div class="listener-modal">
      <p class="listener-modal__hint">
        {{ t('layout.status.listener.hint1') }}
        {{ t('layout.status.listener.hint2') }}
      </p>
      <p v-if="proxyStore.running.value" class="listener-modal__warning">
        {{ t('layout.status.listener.hint3') }}
      </p>

      <div class="listener-modal__rows">
        <ListenerRowsEditor v-model="drafts" :disabled="saving" />
      </div>

      <p v-if="errorText" class="listener-modal__error" role="alert">{{ errorText }}</p>
    </div>

    <template #footer>
      <button type="button" class="modal-btn" :disabled="saving" @click="handleCancel">{{ t('layout.status.listener.cancel') }}</button>
      <button type="button" class="modal-btn modal-btn--primary" :disabled="saving" @click="handleSave">
        {{ saving ? t('layout.status.listener.saving') : t('layout.status.listener.save') }}
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { proxyStore } from '@/stores/proxy'

const { t } = useI18n()
import {
  createListenerDrafts,
  validateListenerDrafts,
  type ListenerDraft
} from '@/utils/proxyListeners'
import ListenerRowsEditor from './ListenerRowsEditor.vue'

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const drafts = ref<ListenerDraft[]>(createListenerDrafts([]))
const errorText = ref<string | null>(null)
const saving = proxyStore.saving

const validation = computed(() => validateListenerDrafts(drafts.value))

watch(() => props.modelValue, (open) => {
  if (!open) return
  drafts.value = createListenerDrafts(proxyStore.configured.value)
  errorText.value = null
})

function handleModelUpdate(value: boolean) {
  if (saving.value && !value) return
  emit('update:modelValue', value)
}

function handleCancel() {
  emit('update:modelValue', false)
}

async function handleSave() {
  if (saving.value) return
  if (validation.value.error) {
    errorText.value = validation.value.error
    return
  }
  try {
    const restarted = await proxyStore.saveListeners(validation.value.listeners)
    toast.success(restarted ? t('layout.status.listener.savedRestarted') : t('layout.status.listener.saved'))
    emit('update:modelValue', false)
  } catch (error) {
    errorText.value = proxyStore.lastError.value
      ?? (error instanceof Error ? error.message : String(error))
  }
}
</script>

<style scoped>
.listener-modal {
  @apply flex flex-col gap-3;
}

.listener-modal__hint {
  @apply text-xs leading-5 text-gray-500;
}

.listener-modal__warning {
  @apply text-xs leading-5 text-amber-600;
}

.listener-modal__rows {
  @apply flex flex-col gap-2;
}

.listener-modal__error {
  @apply text-xs leading-5 text-red-600;
}

.modal-btn {
  @apply px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700
         hover:bg-gray-50 disabled:opacity-60;
}

.modal-btn--primary {
  @apply bg-emerald-600 border-emerald-600 text-on-accent hover:bg-emerald-700;
}
</style>
