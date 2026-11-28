<template>
  <div class="listener-rows">
    <div class="listener-rows__rows">
      <div v-for="(draft, index) in modelValue" :key="index" class="listener-row">
        <input
          :value="draft.host"
          class="listener-input listener-input--host"
          type="text"
          spellcheck="false"
          placeholder="0.0.0.0"
          :disabled="disabled"
          :aria-label="t('layout.status.listener.addrAria', { n: index + 1 })"
          @input="updateRow(index, { host: ($event.target as HTMLInputElement).value })"
        />
        <input
          :value="draft.port"
          class="listener-input listener-input--port"
          type="number"
          min="1"
          max="65535"
          placeholder="8888"
          :disabled="disabled"
          :aria-label="t('layout.status.listener.portAria', { n: index + 1 })"
          @input="updateRow(index, { port: ($event.target as HTMLInputElement).value })"
        />
        <button
          type="button"
          class="listener-remove"
          :disabled="disabled || modelValue.length <= 1"
          :title="modelValue.length <= 1 ? t('layout.status.listener.delMin') : t('layout.status.listener.delTitle')"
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
      :disabled="disabled || modelValue.length >= MAX_LISTENERS"
      @click="addRow"
    >
      <RiAddLine size="16" class="mr-1" />
      {{ t('layout.status.listener.add') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDeleteBinLine } from '@remixicon/vue'
import { MAX_LISTENERS, type ListenerDraft } from '@/utils/proxyListeners'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{ modelValue: ListenerDraft[]; disabled?: boolean }>(),
  { disabled: false }
)

const emit = defineEmits<{ 'update:modelValue': [value: ListenerDraft[]] }>()

function updateRow(index: number, patch: Partial<ListenerDraft>): void {
  emit(
    'update:modelValue',
    props.modelValue.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
  )
}

function addRow(): void {
  if (props.modelValue.length >= MAX_LISTENERS) return
  emit('update:modelValue', [...props.modelValue, { host: '', port: '' }])
}

function removeRow(index: number): void {
  if (props.modelValue.length <= 1) return
  emit(
    'update:modelValue',
    props.modelValue.filter((_, rowIndex) => rowIndex !== index)
  )
}
</script>

<style scoped>
.listener-rows {
  @apply flex flex-col gap-2;
}

.listener-rows__rows {
  @apply flex flex-col gap-2;
}

.listener-row {
  @apply grid gap-2;
  grid-template-columns: 1fr 6rem 2rem;
}

.listener-input {
  @apply h-9 px-3 text-sm border border-gray-300 rounded font-mono
         focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent
         disabled:bg-gray-100 disabled:text-gray-400;
}

.listener-remove {
  @apply h-9 flex items-center justify-center rounded border border-transparent
         text-gray-400 hover:text-red-600 hover:bg-red-50
         disabled:opacity-40 disabled:hover:text-gray-400 disabled:hover:bg-transparent;
}

.listener-add {
  @apply flex items-center justify-center h-9 rounded border border-dashed border-gray-300
         text-sm text-gray-600 hover:border-emerald-400 hover:text-emerald-600
         disabled:opacity-40;
}
</style>