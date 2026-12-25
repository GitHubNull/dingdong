<template>
  <GModal
    :model-value="modelValue"
    :title="pair ? t('intruder.pairDialog.titleEdit') : t('intruder.pairDialog.titleAdd')"
    :width="440"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="intruder-payload-pair-form" ref="formRef" @submit.prevent="save">
      <div class="pair-fields">
        <GInput
          :label="t('intruder.pairDialog.fromLabel')"
          size="sm"
          :placeholder="t('intruder.pairDialog.fromPlaceholder')"
          :model-value="from"
          :error="error"
          @update:model-value="updateFrom"
        />
        <GInput
          :label="t('intruder.pairDialog.toLabel')"
          size="sm"
          :placeholder="t('intruder.pairDialog.toPlaceholder')"
          :model-value="to"
          @update:model-value="to = $event"
        />
      </div>
      <p class="hint">{{ t('intruder.pairDialog.hint') }}</p>
    </form>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">{{ t('intruder.pairDialog.cancel') }}</button>
      <button type="submit" form="intruder-payload-pair-form" class="footer-btn primary">{{ t('intruder.pairDialog.save') }}</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

import type { PayloadPair } from './payloadSetHelpers'
import { useNestedModalGuard } from './useNestedModalGuard'

const props = defineProps<{
  modelValue: boolean
  pair: PayloadPair | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [pair: PayloadPair]
}>()

const { open, close } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const formRef = ref<HTMLFormElement>()
const from = ref(props.pair?.[0] ?? '')
const to = ref(props.pair?.[1] ?? '')
const error = ref('')

function focusFirst(): void {
  nextTick(() => formRef.value?.querySelector('input')?.focus())
}

onMounted(focusFirst)

watch(
  () => props.pair,
  (pair) => {
    from.value = pair?.[0] ?? ''
    to.value = pair?.[1] ?? ''
    error.value = ''
  }
)

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    from.value = props.pair?.[0] ?? ''
    to.value = props.pair?.[1] ?? ''
    error.value = ''
    focusFirst()
  }
)

function updateFrom(value: string): void {
  from.value = value
  if (error.value) error.value = ''
}

function save(): void {
  if (from.value === '') {
    error.value = t('intruder.pairDialog.emptyError')
    return
  }
  emit('save', [from.value, to.value])
}
</script>

<style scoped>
.pair-fields {
  @apply grid grid-cols-2 gap-2;
}

.hint {
  @apply mt-1 text-[11px] text-gray-400;
}

.footer-btn {
  @apply px-3 py-1 rounded border border-gray-300 text-xs text-gray-600 bg-white hover:bg-gray-50;
}

.footer-btn.primary {
  @apply border-blue-500 bg-blue-500 text-on-accent hover:bg-blue-600;
}
</style>
