<template>
  <div class="plugin-tab-sidebar">
    <div class="panel-header">
      <DdIcon name="dd-plugins" size="16" class="panel-icon" />
      <span class="panel-title">{{ t('plugins.nav.title') }}</span>
    </div>

    <div class="panel-body">
      <button
        v-for="plugin in entries"
        :key="plugin.id"
        type="button"
        class="plugin-entry"
        :class="{
          active: activePluginTab === plugin.id,
          disabled: !plugin.enabled
        }"
        :title="plugin.description || plugin.name"
        @click="navigationStore.openPluginTab(plugin.id)"
      >
        <span
          class="entry-icon"
          :style="{ backgroundColor: iconOf(plugin) ? 'rgb(var(--c-blue-500))' : pluginBadgeColor(plugin.name) }"
        >
          <component :is="iconOf(plugin)" v-if="iconOf(plugin)" size="16" />
          <template v-else>{{ pluginInitial(plugin.name) }}</template>
        </span>
        <span class="entry-name">{{ plugin.name }}</span>
        <span v-if="plugin.status === 'error'" class="entry-error" :title="plugin.lastError || ''" />
      </button>

      <GEmpty
        v-if="plugins.length > 0 && entries.length === 0"
        :description="t('plugins.nav.empty')"
        size="small"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { DdIcon } from '@/components/ui/icon'
import type { PluginInfo } from '@/services/api'
import { navigationStore } from '@/stores/navigation'
import { pluginsStore } from '@/stores/plugins'
import { pluginBadgeColor, pluginIconComponent, pluginInitial } from '@/utils/pluginIcons'

const { t } = useI18n()

const { plugins } = pluginsStore
const activePluginTab = navigationStore.activePluginTab

const entries = computed(() => plugins.value.filter((plugin) => plugin.hasUi || plugin.hasConfigSchema))

function iconOf(plugin: PluginInfo) {
  return pluginIconComponent(plugin.icon)
}

onMounted(() => {
  pluginsStore.subscribe()
  void pluginsStore.ensureLoaded()
})
</script>

<style scoped>
.plugin-tab-sidebar {
  @apply flex h-full min-h-0 flex-col bg-white;
}

.panel-header {
  @apply flex flex-none items-center gap-2 border-b border-gray-200 px-3 py-2;
}

.panel-icon {
  @apply text-blue-600;
}

.panel-title {
  @apply text-sm font-medium text-gray-800;
}

.panel-body {
  @apply min-h-0 flex-1 space-y-1 overflow-y-auto p-2;
}

.plugin-entry {
  @apply flex w-full items-center gap-2 rounded-lg border border-transparent px-2 py-1.5
         text-left text-sm text-gray-700 transition-colors duration-150
         hover:bg-gray-50 hover:text-gray-900;
}

.plugin-entry.active {
  @apply border-blue-200 bg-blue-50 text-blue-700;
}

.plugin-entry.disabled {
  @apply opacity-50;
}

.plugin-entry.disabled.active {
  @apply opacity-80;
}

.entry-icon {
  @apply flex h-6 w-6 flex-none items-center justify-center rounded-md
         text-xs font-semibold text-white;
}

.entry-name {
  @apply min-w-0 flex-1 truncate;
}

.entry-error {
  @apply h-2 w-2 flex-none rounded-full bg-red-500;
}
</style>
