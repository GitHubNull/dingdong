<template>
  <div class="env-envbar">
    <span class="toolbar-label">{{ t('environment.panel.environmentLabel') }}</span>
    <GSelect
      :model-value="activeId ?? ''"
      :options="options"
      :placeholder="t('environment.panel.emptyAdvanced')"
      size="small"
      class="env-select"
      @update:model-value="emit('update:activeId', String($event))"
    />
    <span class="count-chip">
      {{ t('environment.panel.variableCount', { count: variableCount }) }}
    </span>
    <div class="envbar-actions">
      <GButton variant="action" size="sm" class="envbar-btn" @click="emit('add')">
        <template #icon><DdPlus size="14" /></template>
        {{ t('environment.panel.addEnvironment') }}
      </GButton>
      <GButton variant="action" size="sm" class="envbar-btn" :disabled="!activeId" @click="emit('rename')">
        <template #icon><DdEdit size="14" /></template>
        {{ t('environment.panel.renameEnvironment') }}
      </GButton>
      <GButton
        variant="action"
        size="sm"
        class="envbar-btn"
        :disabled="environments.length <= 1"
        :title="environments.length <= 1 ? t('environment.panel.deleteEnvDefaultNote') : ''"
        @click="emit('delete')"
      >
        <template #icon><DdDelete size="14" /></template>
        {{ t('environment.panel.deleteEnvironment') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdEdit, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import type { EnvEnvironment } from '@/services/api/environmentTypes'

const props = defineProps<{
  environments: EnvEnvironment[]
  activeId: string | null
  variableCount: number
}>()

const emit = defineEmits<{
  'update:activeId': [id: string]
  add: []
  rename: []
  delete: []
}>()

const { t } = useI18n()

const options = computed(() =>
  props.environments.map((env) => ({ label: env.name, value: env.id }))
)
</script>

<style scoped>
.env-envbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-1.5;
}

.toolbar-label {
  @apply text-xs font-medium text-gray-700;
}

.env-select {
  @apply w-60;
}

.count-chip {
  @apply rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}

.envbar-actions {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.envbar-btn {
  @apply shrink-0 whitespace-nowrap;
}
</style>
