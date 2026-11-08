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
        <div v-for="(draft, index) in drafts" :key="index" class="listener-row">
          <input
            v-model="draft.host"
            class="listener-input listener-input--host"
            type="text"
            spellcheck="false"
            placeholder="0.0.0.0"
            :disabled="saving"
            :aria-label="t('layout.status.listener.addrAria', { n: index + 1 })"
          />
          <input
            v-model="draft.port"
            class="listener-input listener-input--port"
            type="number"
            min="1"
            max="65535"
            placeholder="8888"
            :disabled="saving"
            :aria-label="t('layout.status.listener.portAria', { n: index + 1 })"
          />
          <button
            type="button"
            class="listener-remove"
            :disabled="saving || drafts.length <= 1"
            :title="drafts.length <= 1 ? t('layout.status.listener.delMin') : t('layout.status.listener.delTitle')"
            :aria-label="t('layout.status.listener.delAria')"
            @click="removeRow(index)"
          >
            <RiDeleteBinLine size="16" />
          </button>
        </div>
      </div>

      <button
        type="button"
        class="listener-add"
        :disabled="saving || drafts.length >= MAX_LISTENERS"
        @click="addRow"
      >
        <RiAddLine size="16" class="mr-1" />
        {{ t('layout.status.listener.add') }}
      </button>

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
import { RiAddLine, RiDeleteBinLine } from '@remixicon/vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { proxyStore } from '@/stores/proxy'

const { t } = useI18n()
import {
  MAX_LISTENERS,
  createListenerDrafts,
  validateListenerDrafts,
  type ListenerDraft
} from '@/utils/proxyListeners'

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

function addRow() {
  if (drafts.value.length >= MAX_LISTENERS) return
  drafts.value.push({ host: '', port: '' })
}

function removeRow(index: number) {
  if (drafts.value.length <= 1) return
  drafts.value.splice(index, 1)
}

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

.listener-row {
  @apply grid gap-2;
  grid-template-columns: 1fr 6rem 2rem;
}

.listener-input {
  @apply h-9 px-3 text-sm border border-gray-300 rounded
         focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent
         disabled:bg-gray-100 disabled:text-gray-400;
}

.listener-input--host {
  @apply font-mono;
}

.listener-input--port {
  @apply font-mono;
}

.listener-remove {
  @apply h-9 flex items-center justify-center rounded border border-transparent
         text-gray-400 hover:text-red-600 hover:bg-red-50
         disabled:opacity-40 disabled:hover:text-gray-400 disabled:hover:bg-transparent;
}

.listener-add {
  @apply flex items-center justify-center h-9 rounded border border-dashed border-gray-300
         text-sm text-gray-600 hover:border-emerald-400 hover:text-emerald-600
         disabled:opacity-40 disabled:hover:border-gray-300 disabled:hover:text-gray-600;
}

.listener-modal__error {
  @apply text-xs leading-5 text-red-600;
}

.modal-btn {
  @apply px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700
         hover:bg-gray-50 disabled:opacity-60;
}

.modal-btn--primary {
  @apply bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700;
}
</style>
