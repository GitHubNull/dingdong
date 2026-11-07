<template>
  <GModal
    :model-value="modelValue"
    :title="editing ? '编辑 Payload' : '添加 Payload'"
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
        label="Payload 值"
        :rows="3"
        resize="none"
        placeholder="输入一个 payload 值"
        :model-value="text"
        :error="error"
        @update:model-value="updateText"
      />
      <p class="hint">一个条目一个值；首尾空白会被去除。批量添加请使用「粘贴」或「导入」。</p>
      <p class="hint">Ctrl/Cmd + Enter 保存，Esc 取消。</p>
    </form>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">取消</button>
      <button type="submit" form="intruder-payload-item-form" class="footer-btn primary">保存</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import GModal from '@/components/ui/feedback/GModal.vue'
import GTextarea from '@/components/ui/basic/GTextarea.vue'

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
    error.value = 'Payload 不能为空'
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
  @apply border-blue-500 bg-blue-500 text-white hover:bg-blue-600;
}
</style>
