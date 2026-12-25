<template>
  <GModal
    :model-value="modelValue"
    :title="editing ? t('intruder.itemDialog.titleEdit') : t('intruder.itemDialog.titleAdd')"
    :width="460"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form
      id="intruder-payload-item-form"
      ref="formRef"
      @submit.prevent="save"
      @keydown.ctrl.enter.prevent="save"
      @keydown.meta.enter.prevent="save"
    >
      <GTextarea
        :label="t('intruder.itemDialog.valueLabel')"
        :rows="3"
        resize="none"
        :placeholder="t('intruder.itemDialog.placeholder')"
        :model-value="text"
        :error="error"
        @update:model-value="updateText"
      />
      <p class="hint">{{ t('intruder.itemDialog.hint1') }}</p>
      <p class="hint">{{ t('intruder.itemDialog.hint2') }}</p>
    </form>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">{{ t('intruder.itemDialog.cancel') }}</button>
      <button type="submit" form="intruder-payload-item-form" class="footer-btn primary">{{ t('intruder.itemDialog.save') }}</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'

import { useNestedModalGuard } from './useNestedModalGuard'

const props = defineProps<{
  modelValue: boolean
  value: string
  editing: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [value: string]
}>()

const { open, close } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const formRef = ref<HTMLFormElement>()
const text = ref(props.value)
const error = ref('')

function focusTextarea(): void {
  nextTick(() => formRef.value?.querySelector('textarea')?.focus())
}

onMounted(focusTextarea)

watch(
  () => props.value,
  (value) => {
    text.value = value
    error.value = ''
  }
)

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    text.value = props.value
    error.value = ''
    focusTextarea()
  }
)

function updateText(value: string): void {
  text.value = value
  if (error.value) error.value = ''
}

function save(): void {
  const value = text.value.trim()
  if (!value) {
    error.value = t('intruder.itemDialog.emptyError')
    return
  }
  emit('save', value)
}
</script>

<style scoped>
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
