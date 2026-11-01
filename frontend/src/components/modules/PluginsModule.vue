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
        />
      </div>
      <PluginDetailTabs
        :plugin="selectedPlugin"
        :output-entries="selectedOutput"
        @clear-output="clearOutput"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'

import { pluginsStore } from '@/stores/plugins'
import { usePluginManager } from './composables/usePluginManager'
import PluginToolbar from '@/components/plugins/PluginToolbar.vue'
import PluginTable from '@/components/plugins/PluginTable.vue'
import PluginDetailTabs from '@/components/plugins/PluginDetailTabs.vue'

const { plugins, selectedId, outputs } = pluginsStore
const { addPlugin, removePlugin, toggleEnabled, changePriority, reloadPlugin } = usePluginManager()

const selectedPlugin = computed(
  () => plugins.value.find((plugin) => plugin.id === selectedId.value) ?? null
)

const selectedOutput = computed(() =>
  selectedId.value ? (outputs.get(selectedId.value) ?? []) : []
)

watch(selectedId, (id) => {
  if (id) void pluginsStore.loadOutput(id)
})

onMounted(() => {
  pluginsStore.subscribe()
  void pluginsStore.load().then(() => {
    if (selectedId.value) void pluginsStore.loadOutput(selectedId.value)
  })
})

function clearOutput(id: string) {
  void pluginsStore.clearOutput(id)
}
</script>

<style scoped>
.plugins-module {
  @apply flex h-full flex-col bg-white;
}

.plugins-body {
  @apply grid min-h-0 flex-1 grid-rows-[1fr_280px];
}

.plugins-list {
  @apply min-h-0 overflow-y-auto;
}
</style>
