<template>
  <div class="pipeline-right-panel">
    <div class="right-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="right-tab"
        :class="{ 'right-tab--active': activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="pipelineStore.setRightTab(tab.id)"
      >
        <span>{{ tab.label }}</span>
        <span v-if="tab.id === 'debug' && debugCount > 0" class="tab-badge">
          {{ debugCount > 99 ? '99+' : debugCount }}
        </span>
      </button>
    </div>
    <div class="right-body">
      <PipelineConfigPanel v-if="activeTab === 'config'" />
      <PipelineDebugPanel v-else-if="activeTab === 'debug'" />
      <PipelineHelpPanel v-else />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { pipelineStore, type PipelineRightTab } from '@/stores/pipeline'
import { pipelineDebugStore } from '@/stores/pipelineDebug'
import PipelineConfigPanel from './PipelineConfigPanel.vue'
import PipelineDebugPanel from './PipelineDebugPanel.vue'
import PipelineHelpPanel from './PipelineHelpPanel.vue'

const { t } = useI18n()
const activeTab = pipelineStore.rightTab
const debugCount = computed(() => pipelineDebugStore.entries.value.length)
const tabs = computed<{ id: PipelineRightTab; label: string }[]>(() => [
  { id: 'config', label: t('pipeline.rightPanel.config') },
  { id: 'debug', label: t('pipeline.rightPanel.debug') },
  { id: 'help', label: t('pipeline.rightPanel.help') }
])
</script>

<style scoped>
.pipeline-right-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  background: rgb(var(--c-white));
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  overflow: hidden;
}

.right-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  padding: 0 8px;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  flex-shrink: 0;
}

.right-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 9px 10px;
  margin-bottom: -1px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: rgb(var(--c-gray-500));
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.12s ease, border-color 0.12s ease;
}

.right-tab:hover {
  color: rgb(var(--c-gray-700));
}

.right-tab--active {
  color: rgb(var(--c-blue-600));
  border-bottom-color: rgb(var(--c-blue-600));
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
  font-size: 10px;
  font-weight: 600;
}

.right-tab--active .tab-badge {
  background: rgb(var(--c-blue-600));
  color: #fff;
}

.right-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
