<template>
  <GModal
    :model-value="modelValue"
    :title="mode === 'add' ? t('environment.panel.envNameTitleAdd') : t('environment.panel.envNameTitleRename')"
    :width="460"
    size="small"
    compact-header
    @update:model-value="emit('update:modelValue', $event)"
  >
    <label class="field">
      <span class="field-label">{{ t('environment.panel.envNameLabel') }}</span>
      <input
        ref="inputRef"
        v-model="name"
        type="text"
        class="field-input"
        :class="{ invalid: showError && errorMessage }"
        :placeholder="t('environment.panel.envNamePlaceholder')"
        maxlength="128"
        @keyup.enter="submit"
      />
      <span v-if="showError && errorMessage" class="field-error">{{ errorMessage }}</span>
    </label>
    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('common.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="submit">
        {{ t('common.confirm') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { MAX_VARIABLE_NAME_LEN } from '@/services/api/environmentTypes'

const props = defineProps<{
  modelValue: boolean
  mode: 'add' | 'rename'
  initialName?: string
  existingNames: string[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [name: string]
}>()

const { t } = useI18n()

const name = ref('')
const submitted = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

const showError = computed(() => submitted.value)

const errorMessage = computed(() => {
  const trimmed = name.value.trim()
  if (!trimmed) return t('environment.panel.envNameRequired')
  if (trimmed.length > MAX_VARIABLE_NAME_LEN) {
    return t('environment.panel.envNameTooLong', { max: MAX_VARIABLE_NAME_LEN })
  }
  const taken = props.existingNames.filter(
    (item) => !(props.mode === 'rename' && item === props.initialName)
  )
  if (taken.includes(trimmed)) return t('environment.panel.envNameDuplicate')
  return ''
})

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return
    name.value = props.initialName ?? ''
    submitted.value = false
    await nextTick()
    inputRef.value?.focus()
    inputRef.value?.select()
  }
)

function submit(): void {
  submitted.value = true
  if (errorMessage.value) return
  emit('submit', name.value.trim())
  emit('update:modelValue', false)
}
</script>

<style scoped>
.field {
  @apply flex flex-col gap-1;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-input {
  @apply w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800 outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100;
}

.field-input.invalid {
  @apply border-red-400 focus:border-red-400 focus:ring-red-100;
}

.field-error {
  @apply text-[11px] text-red-600;
}
</style>
