<template>
  <div class="plugin-meta">
    <div class="meta-header">{{ t('plugins.meta.title') }}</div>
    <div class="meta-body">
      <template v-if="plugin">
        <div class="detail-grid">
          <span class="detail-label">{{ t('plugins.detail.name') }}</span><span>{{ plugin.name }}</span>
          <span class="detail-label">{{ t('plugins.detail.version') }}</span><span>{{ plugin.version }}</span>
          <span class="detail-label">{{ t('plugins.detail.author') }}</span><span>{{ plugin.author || '—' }}</span>
          <span class="detail-label">{{ t('plugins.detail.priority') }}</span><span>{{ plugin.priority }}</span>
          <span class="detail-label">{{ t('plugins.detail.scopes') }}</span><span>{{ plugin.scopes.join(', ') }}</span>
          <span class="detail-label">{{ t('plugins.detail.hooks') }}</span><span>{{ plugin.hooks.join(', ') }}</span>
          <span class="detail-label">{{ t('plugins.detail.description') }}</span><span>{{ plugin.description || '—' }}</span>
        </div>
        <div v-if="plugin.lastError" class="detail-error">{{ plugin.lastError }}</div>
      </template>
      <GEmpty v-else :description="t('plugins.detail.selectPrompt')" size="small" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { PluginInfo } from '@/services/api'

defineProps<{ plugin: PluginInfo | null }>()

const { t } = useI18n()
</script>

<style scoped>
.plugin-meta {
  @apply flex h-full min-h-0 flex-col border-t border-gray-200 bg-white;
}

.meta-header {
  @apply flex-none border-b border-gray-100 px-4 py-1.5 text-xs font-medium text-gray-500;
}

.meta-body {
  @apply min-h-0 flex-1 overflow-y-auto p-4;
}

.detail-grid {
  @apply grid grid-cols-[100px_1fr] gap-x-4 gap-y-2 text-sm;
}

.detail-label {
  @apply text-gray-500;
}

.detail-error {
  @apply mt-3 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700;
}
</style>
