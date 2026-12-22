<template>
  <div class="plugin-workspace">
    <template v-if="plugin">
      <div class="workspace-header">
        <span
          class="workspace-icon"
          :style="{ backgroundColor: iconComponent ? 'rgb(var(--c-blue-500))' : pluginBadgeColor(plugin.name) }"
        >
          <component :is="iconComponent" v-if="iconComponent" size="16" />
          <template v-else>{{ pluginInitial(plugin.name) }}</template>
        </span>
        <span class="workspace-name">{{ plugin.name }}</span>
        <span class="workspace-version">v{{ plugin.version }}</span>
        <GBadge size="small" :variant="statusVariant(plugin.status)" :title="plugin.lastError || ''">
          {{ statusText(plugin.status) }}
        </GBadge>
        <GButton
          v-if="plugin.status !== 'running'"
          variant="primary"
          size="sm"
          class="ml-auto"
          :loading="starting"
          @click="startPlugin"
        >
          {{ startLabel(plugin) }}
        </GButton>
      </div>

      <div class="workspace-body">
        <PluginUiFrame
          v-if="plugin.hasUi && plugin.status === 'running'"
          :plugin-id="plugin.id"
        />
        <div v-else-if="plugin.hasUi" class="workspace-idle">
          <GEmpty :description="t('plugins.workspace.notRunning')" />
        </div>
        <div v-else class="workspace-fallback">
          <p class="fallback-hint">{{ t('plugins.workspace.fallbackHint') }}</p>
          <PluginConfigForm
            :plugin-id="plugin.id"
            :schema="configFields"
            :model="configModel"
            @saved="(config) => (configModel = config)"
          />
        </div>
      </div>
    </template>

    <GEmpty v-else :description="t('plugins.workspace.missing')" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GBadge from 'dingdong-ui/components/display/GBadge.vue'
import { toast } from '@/composables/useToast'
import PluginConfigForm from '@/components/plugins/PluginConfigForm.vue'
import PluginUiFrame from '@/components/plugins/PluginUiFrame.vue'
import { apiService } from '@/services/api'
import { pluginsStore } from '@/stores/plugins'
import { pluginBadgeColor, pluginIconComponent, pluginInitial } from '@/utils/pluginIcons'

const { t } = useI18n()

const props = defineProps<{ pluginId: string }>()

const { plugins } = pluginsStore

const plugin = computed(() => plugins.value.find((item) => item.id === props.pluginId) ?? null)
const iconComponent = computed(() => pluginIconComponent(plugin.value?.icon))
const configFields = computed(() => plugin.value?.configSchema?.properties ?? {})
const configModel = ref<Record<string, unknown>>({})
const starting = ref(false)

async function startPlugin(): Promise<void> {
  if (!plugin.value) return
  starting.value = true
  try {
    await pluginsStore.setEnabled(plugin.value.id, true)
    toast.success(t('plugins.workspace.started'))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  } finally {
    starting.value = false
  }
}

async function loadConfig() {
  if (!plugin.value || plugin.value.hasUi || !plugin.value.hasConfigSchema) {
    configModel.value = {}
    return
  }
  try {
    configModel.value = await apiService.getPluginConfig(props.pluginId)
  } catch {
    configModel.value = {}
  }
}

watch(
  () => [props.pluginId, plugin.value?.hasUi, plugin.value?.hasConfigSchema],
  () => {
    void loadConfig()
  },
  { immediate: true }
)

onMounted(() => {
  pluginsStore.subscribe()
  void pluginsStore.ensureLoaded()
})

function startLabel(info: { enabled: boolean; status: string }): string {
  if (!info.enabled) return t('plugins.workspace.enable')
  if (info.status === 'error') return t('plugins.workspace.retry')
  return t('plugins.workspace.start')
}

function statusText(status: string): string {
  return (
    ({ stopped: t('plugins.table.statusStopped'), starting: t('plugins.table.statusStarting'), running: t('plugins.table.statusRunning'), error: t('plugins.table.statusError') } as Record<string, string>)[status] || status
  )
}

function statusVariant(status: string): 'success' | 'warning' | 'danger' | 'default' {
  return (
    { running: 'success', starting: 'warning', error: 'danger' } as Record<
      string,
      'success' | 'warning' | 'danger'
    >
  )[status] || 'default'
}
</script>

<style scoped>
.plugin-workspace {
  @apply flex h-full min-h-0 flex-col bg-white;
}

.workspace-header {
  @apply flex flex-none items-center gap-2 border-b border-gray-200 px-3 py-1.5;
}

.workspace-icon {
  @apply flex h-6 w-6 flex-none items-center justify-center rounded-md
         text-xs font-semibold text-white;
}

.workspace-name {
  @apply text-sm font-medium text-gray-800;
}

.workspace-version {
  @apply text-xs text-gray-500;
}

.workspace-body {
  @apply min-h-0 flex-1;
}

.workspace-idle {
  @apply flex h-full items-center justify-center;
}

.workspace-fallback {
  @apply h-full overflow-y-auto;
}

.fallback-hint {
  @apply px-4 pt-3 text-xs text-gray-500;
}
</style>
