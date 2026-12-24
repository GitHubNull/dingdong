<template>
  <GModal
    :model-value="modelValue"
    :title="t('common.project.newDialog.title')"
    size="medium"
    :mask-closable="!busy"
    :close-on-escape="!busy"
    @update:model-value="handleUpdate"
  >
    <div class="new-project-form">
      <label class="field">
        <span class="field-label">{{ t('common.project.newDialog.name') }}</span>
        <GInput v-model="name" :placeholder="t('common.project.newDialog.namePlaceholder')" />
      </label>
      <label class="field">
        <span class="field-label">{{ t('common.project.newDialog.description') }}</span>
        <GTextarea
          v-model="description"
          :rows="3"
          :placeholder="t('common.project.newDialog.descriptionPlaceholder')"
        />
      </label>
      <div class="field-grid">
        <label class="field">
          <span class="field-label">{{ t('common.project.newDialog.client') }}</span>
          <GInput v-model="client" />
        </label>
        <label class="field">
          <span class="field-label">{{ t('common.project.newDialog.operator') }}</span>
          <GInput v-model="operator" />
        </label>
      </div>
      <label class="field">
        <span class="field-label">{{ t('common.project.newDialog.path') }}</span>
        <div class="path-row">
          <GInput v-model="path" readonly />
          <GButton size="sm" variant="secondary" :loading="choosing" @click="choosePath">
            {{ t('common.project.newDialog.choosePath') }}
          </GButton>
        </div>
      </label>
      <p v-if="formError" class="form-error">{{ formError }}</p>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <GButton variant="secondary" :disabled="busy" @click="close">
          {{ t('common.project.newDialog.cancel') }}
        </GButton>
        <GButton variant="primary" :loading="busy" @click="submit">
          {{ t('common.project.newDialog.create') }}
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiService } from '@/services/api'
import { filenameStamp } from '@/stores/datetimeFormat'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import type { CreateProjectInput } from '@/services/api/projectTypes'

const props = defineProps<{
  modelValue: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  create: [input: CreateProjectInput]
}>()

const { t } = useI18n()
const name = ref('')
const description = ref('')
const client = ref('')
const operator = ref('')
const path = ref('')
const formError = ref('')
const choosing = ref(false)

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    name.value = ''
    description.value = ''
    client.value = ''
    operator.value = ''
    path.value = ''
    formError.value = ''
  }
)

function handleUpdate(value: boolean): void {
  if (!value) close()
}

function close(): void {
  if (props.busy) return
  emit('update:modelValue', false)
}

function safeBaseName(): string {
  const value = name.value.trim().replace(/[\\/:*?"<>|]/g, '-')
  return value || 'project'
}

async function choosePath(): Promise<void> {
  choosing.value = true
  try {
    path.value = await apiService.chooseSavePath(`${safeBaseName()}-${filenameStamp()}.ddproj`, [
      { name: '叮咚工程', extensions: ['ddproj'] }
    ])
  } catch (cause) {
    formError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    choosing.value = false
  }
}

function submit(): void {
  if (!name.value.trim()) {
    formError.value = t('common.project.newDialog.nameRequired')
    return
  }
  if (!path.value.trim()) {
    formError.value = t('common.project.newDialog.pathRequired')
    return
  }
  formError.value = ''
  emit('create', {
    name: name.value.trim(),
    description: description.value.trim(),
    client: client.value.trim(),
    operator: operator.value.trim(),
    path: path.value.trim()
  })
}
</script>

<style scoped>
.new-project-form {
  @apply flex flex-col gap-4;
}

.field {
  @apply flex flex-col gap-1.5;
}

.field-label {
  @apply text-sm font-medium text-gray-700;
}

.field-grid {
  @apply grid grid-cols-2 gap-4;
}

.path-row {
  @apply flex items-center gap-2;
}

.form-error {
  @apply text-sm text-red-600;
}

.dialog-footer {
  @apply flex justify-end gap-2;
}
</style>
