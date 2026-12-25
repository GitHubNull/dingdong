<template>
  <div class="env-scopebar">
    <span class="toolbar-label">{{ t('environment.panel.scopeLabel') }}</span>
    <GCheckbox
      v-for="key in ENV_SCOPE_KEYS"
      :key="key"
      :model-value="scopes[key]"
      size="small"
      :label="scopeLabel(key)"
      @update:model-value="emit('update', key, $event)"
    />
    <span class="scope-hint">{{ t('environment.panel.scopeTrafficHint') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import { ENV_SCOPE_KEYS, type EnvScopeKey, type EnvScopes } from '@/services/api/environmentTypes'

defineProps<{
  scopes: EnvScopes
}>()

const emit = defineEmits<{
  update: [key: EnvScopeKey, value: boolean]
}>()

const { t } = useI18n()

const SCOPE_LABEL_KEYS: Record<EnvScopeKey, string> = {
  history: 'environment.panel.scopeHistory',
  repeater: 'environment.panel.scopeRepeater',
  intruder: 'environment.panel.scopeIntruder',
  authz: 'environment.panel.scopeAuthz'
}

function scopeLabel(key: EnvScopeKey): string {
  return t(SCOPE_LABEL_KEYS[key])
}
</script>

<style scoped>
.env-scopebar {
  @apply flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-gray-200 bg-gray-50 px-3 py-1.5;
}

.toolbar-label {
  @apply text-xs font-medium text-gray-700;
}

.env-scopebar :deep(.g-checkbox__label-text) {
  @apply text-xs;
}

.scope-hint {
  @apply ml-auto text-[11px] text-gray-500;
}
</style>
