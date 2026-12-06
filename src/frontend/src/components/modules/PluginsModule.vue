<template>
  <div class="plugins-module">
    <PluginToolbar
      :selected-id="selectedPlugin?.id ?? ''"
      @add="addPlugin"
      @reload="reloadPlugin"
      @remove="removePlugin"
    />
    <div class="plugins-body">
      <div class="plugins-list">
        <PluginTable
          :plugins="plugins"
          :selected-id="selectedId"
          @select="(id: string) => (selectedId = id)"
          @toggle="toggleEnabled"
          @priority="changePriority"
          @import="addPlugin"
        />
      </div>
      <PluginMetaPanel :plugin="selectedPlugin" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'

import { pluginsStore } from '@/stores/plugins'
import { usePluginManager } from './composables/usePluginManager'
import PluginToolbar from '@/components/plugins/PluginToolbar.vue'
import PluginTable from '@/components/plugins/PluginTable.vue'
import PluginMetaPanel from '@/components/plugins/PluginMetaPanel.vue'

const { plugins, selectedId } = pluginsStore
const { addPlugin, removePlugin, toggleEnabled, changePriority, reloadPlugin } = usePluginManager()

const selectedPlugin = computed(
  () => plugins.value.find((plugin) => plugin.id === selectedId.value) ?? null
)

onMounted(() => {
  pluginsStore.subscribe()
  void pluginsStore.load()
})
</script>

<style scoped>
.plugins-module {
  @apply flex h-full flex-col bg-white;
}

.plugins-body {
  @apply grid min-h-0 flex-1 grid-rows-[1fr_220px];
}

.plugins-list {
  @apply min-h-0 overflow-y-auto;
}
</style>
