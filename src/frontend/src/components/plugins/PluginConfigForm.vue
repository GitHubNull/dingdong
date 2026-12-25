<template>
  <div class="plugin-config-form">
    <GEmpty v-if="fields.length === 0" :description="t('plugins.config.empty')" size="small" />
    <div v-for="field in fields" :key="field.key" class="config-field">
      <label class="field-label" :title="field.schema.description || ''">
        {{ field.schema.label || field.key }}
      </label>
      <GSwitch
        v-if="field.schema.type === 'boolean'"
        :model-value="Boolean(model[field.key])"
        @update:model-value="(value: boolean) => update(field.key, value)"
      />
      <GNumberInput
        v-else-if="field.schema.type === 'number'"
        :model-value="Number(model[field.key] ?? 0)"
        @update:model-value="(value: number | undefined) => update(field.key, value ?? 0)"
      />
      <GSelect
        v-else-if="field.schema.type === 'enum'"
        :model-value="String(model[field.key] ?? '')"
        :options="enumOptions(field.schema)"
        @update:model-value="(value: string | number) => update(field.key, String(value))"
      />
      <GTextarea
        v-else-if="field.schema.type === 'textarea'"
        :model-value="String(model[field.key] ?? '')"
        :rows="3"
        @update:model-value="(value: string) => update(field.key, value)"
      />
      <GInput
        v-else
        :model-value="String(model[field.key] ?? '')"
        @update:model-value="(value: string) => update(field.key, value)"
      />
    </div>
    <div v-if="fields.length > 0" class="config-actions">
      <GButton size="sm" variant="primary" :loading="saving" @click="save">{{ t('plugins.config.save') }}</GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'

import { apiService } from '@/services/api'
import type { PluginConfigSchemaField } from '@/services/api'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

const { t } = useI18n()
import { toast } from '@/composables/useToast'

const props = defineProps<{
  pluginId: string
  schema: Record<string, PluginConfigSchemaField>
  model: Record<string, unknown>
}>()

const emit = defineEmits<{ saved: [config: Record<string, unknown>] }>()

const saving = ref(false)
const draft = ref<Record<string, unknown>>({ ...props.model })

const fields = computed(() =>
  Object.entries(props.schema).map(([key, schema]) => ({ key, schema }))
)

function update(key: string, value: unknown) {
  draft.value[key] = value
}

function enumOptions(schema: PluginConfigSchemaField) {
  return (schema.options ?? []).map((value) => ({ label: value, value }))
}

async function save() {
  saving.value = true
  try {
    await apiService.setPluginConfig(props.pluginId, draft.value)
    emit('saved', { ...draft.value })
    toast.success(t('plugins.config.saved'))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.plugin-config-form {
  @apply flex flex-col gap-3 p-4;
}

.config-field {
  @apply flex items-center gap-3;
}

.field-label {
  @apply w-40 flex-none text-sm text-gray-700;
}

.config-actions {
  @apply flex justify-end border-t border-gray-100 pt-3;
}
</style>
