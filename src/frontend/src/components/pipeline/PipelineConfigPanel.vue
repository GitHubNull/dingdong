<template>
  <div class="config-panel">
    <template v-if="selectedGraph">
      <div class="graph-settings">
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.graph.name') }}</span>
          <GInput v-model="selectedGraph.name" />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.graph.hook') }}</span>
          <GSelect
            :model-value="selectedGraph.hook"
            :options="hookOptions"
            @update:model-value="pipelineStore.setGraphHook(selectedGraph.id, $event as HookPoint)"
          />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.graph.direction') }}</span>
          <GSelect v-model="selectedGraph.direction" :options="directionOptions" />
        </div>
        <div class="graph-actions">
          <GButton variant="toolbar" size="sm" @click="removeGraph">
            {{ t('pipeline.graph.delete') }}
          </GButton>
        </div>
      </div>
      <div class="panel-divider" />
    </template>
    <NodeInspector class="config-inspector" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodeInspector from './NodeInspector.vue'
import { pipelineStore } from '@/stores/pipeline'
import { HOOK_POINTS, LIVE_HOOKS, type HookPoint } from '@/services/api/pipelineTypes'

const { t } = useI18n()
const config = pipelineStore.config
const selectedGraph = pipelineStore.selectedGraph

const hookOptions = computed(() =>
  HOOK_POINTS.map((hook) => ({
    value: hook,
    label:
      hook === 'manual'
        ? t(`pipeline.hooks.${hook}`)
        : t(`pipeline.hooks.${hook}`) +
          (LIVE_HOOKS.includes(hook) ? '' : `（${t('pipeline.hooks.notLive')}）`)
  }))
)
const directionOptions = computed(() =>
  (['request', 'response', 'both'] as const).map((value) => ({
    value,
    label: t(`pipeline.direction.${value}`)
  }))
)

function removeGraph(): void {
  const graph = selectedGraph.value
  if (!graph) return
  const graphs = config.value.graphs
  const index = graphs.findIndex((item) => item.id === graph.id)
  if (index >= 0) graphs.splice(index, 1)
  const next = graphs[index] ?? graphs[index - 1] ?? null
  pipelineStore.selectGraph(next?.id ?? '')
}
</script>

<style scoped>
.config-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.graph-settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  flex-shrink: 0;
}

.graph-actions {
  display: flex;
  justify-content: flex-end;
}

.panel-divider {
  border-top: 1px solid rgb(var(--c-gray-200));
  flex-shrink: 0;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 12px;
  color: rgb(var(--c-gray-700));
}

.config-inspector {
  flex: 1;
  min-height: 0;
}
</style>
