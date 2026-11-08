<template>
  <div class="plugin-detail">
    <GTabs v-model="activeTab" :tabs="tabs" compact>
      <div v-if="activeTab === 'detail'" class="detail-pane">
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
          <div v-if="source" class="detail-source">
            <div class="source-title">{{ t('plugins.detail.sourceTitle', { entry: source.manifest.entry || 'main.go' }) }}</div>
            <pre class="source-code">{{ source.source }}</pre>
          </div>
        </template>
        <GEmpty v-else :description="t('plugins.detail.selectPrompt')" size="small" />
      </div>

      <div v-else-if="activeTab === 'config'" class="detail-pane">
        <PluginConfigForm
          v-if="plugin && configSchema"
          :plugin-id="plugin.id"
          :schema="configSchema"
          :model="configModel"
        />
      </div>

      <div v-else-if="activeTab === 'page'" class="page-pane">
        <PluginUiFrame v-if="plugin?.hasUi" :plugin-id="plugin.id" />
      </div>

      <div v-else-if="activeTab === 'output'" class="output-pane">
        <PluginOutputView
          v-if="plugin"
          :entries="outputEntries"
          @clear="emit('clearOutput', plugin.id)"
        />
      </div>

      <div v-else class="output-pane">
        <PluginOutputView
          v-if="plugin"
          :entries="outputEntries"
          errors-only
          @clear="emit('clearOutput', plugin.id)"
        />
      </div>
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'

import { apiService } from '@/services/api'
import type { PluginInfo, PluginLogEntry } from '@/services/api'
import type { PluginConfigSchemaField } from '@/services/api'
import { GTabs } from '@/components/ui/navigation'

const { t } = useI18n()
import { GEmpty } from '@/components/ui/display'
import PluginConfigForm from './PluginConfigForm.vue'
import PluginOutputView from './PluginOutputView.vue'
import PluginUiFrame from './PluginUiFrame.vue'

const props = defineProps<{
  plugin: PluginInfo | null
  outputEntries: PluginLogEntry[]
}>()

const emit = defineEmits<{ clearOutput: [id: string] }>()

const activeTab = ref('detail')
const source = ref<{ manifest: Record<string, any>; source: string } | null>(null)
const configModel = ref<Record<string, unknown>>({})

const configSchema = computed<Record<string, PluginConfigSchemaField> | null>(() => {
  const schema = source.value?.manifest?.configSchema as
    | { properties?: Record<string, PluginConfigSchemaField> }
    | undefined
  return schema?.properties ?? null
})

const tabs = computed(() => {
  const list = [{ name: 'detail', label: t('plugins.tabs.detail') }]
  if (props.plugin?.hasConfigSchema) list.push({ name: 'config', label: t('plugins.tabs.config') })
  if (props.plugin?.hasUi) list.push({ name: 'page', label: t('plugins.tabs.page') })
  list.push({ name: 'output', label: t('plugins.tabs.output') }, { name: 'errors', label: t('plugins.tabs.errors') })
  return list
})

watch(
  () => props.plugin?.id,
  async (id) => {
    source.value = null
    configModel.value = {}
    activeTab.value = 'detail'
    if (!id) return
    try {
      source.value = await apiService.getPluginSource(id)
    } catch {
      source.value = null
    }
    try {
      configModel.value = await apiService.getPluginConfig(id)
    } catch {
      configModel.value = {}
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.plugin-detail {
  @apply h-full border-t border-gray-200 bg-white;
}

.detail-pane {
  @apply h-full overflow-y-auto p-4;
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

.detail-source {
  @apply mt-4;
}

.source-title {
  @apply mb-1 text-xs font-medium text-gray-500;
}

.source-code {
  @apply max-h-64 overflow-auto rounded bg-gray-50 p-3 font-mono text-xs whitespace-pre-wrap;
}

.page-pane,
.output-pane {
  @apply h-full;
}
</style>
