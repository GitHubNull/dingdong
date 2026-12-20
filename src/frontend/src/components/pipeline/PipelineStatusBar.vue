<!-- 流水线底部状态栏：左侧节点搜索 + 当前图统计，右侧导航器开关与缩放控制（参考 Node-RED 底栏）。 -->
<template>
  <div class="status-bar">
    <div class="status-left">
      <PipelineNodeSearch ref="searchRef" @focus-node="onFocusNode" />
      <span class="status-divider" />
      <span class="status-stat">{{ t('pipeline.statusBar.nodes', { count: nodeCount }) }}</span>
      <span class="status-stat">{{ t('pipeline.statusBar.edges', { count: edgeCount }) }}</span>
    </div>

    <div class="status-right">
      <GTooltip placement="top" :delay="200" :content="t('pipeline.debug.traceHint')">
        <button
          type="button"
          class="status-btn status-btn--trace"
          :class="{ 'status-btn--active': traceState.liveEnabled }"
          :aria-label="t('pipeline.debug.trace')"
          :aria-pressed="traceState.liveEnabled"
          @click="pipelineTrace.setLiveEnabled(!traceState.liveEnabled)"
        >
          <RiRadarLine size="15" />
          <span v-if="traceState.liveEnabled" class="status-trace-dot" />
        </button>
      </GTooltip>
      <span class="status-divider" />
      <span class="zoom-percent" :aria-label="t('pipeline.statusBar.zoom')">{{ zoomPercent }}%</span>
      <span class="status-divider" />
      <GTooltip placement="top" :delay="200">
        <button
          type="button"
          class="status-btn"
          :class="{ 'status-btn--active': prefs.showMinimap }"
          :aria-label="t('pipeline.statusBar.minimap')"
          :aria-pressed="prefs.showMinimap"
          @click="pipelineUi.toggleMinimap()"
        >
          <RiMap2Line size="15" />
        </button>
        <template #content>
          <PipelineShortcutHint :label="t('pipeline.statusBar.minimap')" />
        </template>
      </GTooltip>
      <GTooltip placement="top" :delay="200">
        <button
          type="button"
          class="status-btn"
          :aria-label="t('pipeline.statusBar.zoomOut')"
          @click="emit('zoom-out')"
        >
          <RiSubtractLine size="15" />
        </button>
        <template #content>
          <PipelineShortcutHint :label="t('pipeline.statusBar.zoomOut')" keys="Ctrl+-" />
        </template>
      </GTooltip>
      <GTooltip placement="top" :delay="200">
        <button
          type="button"
          class="status-btn"
          :aria-label="t('pipeline.statusBar.resetZoom')"
          @click="emit('reset-zoom')"
        >
          <RiCircleLine size="13" />
        </button>
        <template #content>
          <PipelineShortcutHint :label="t('pipeline.statusBar.resetZoom')" keys="Ctrl+0" />
        </template>
      </GTooltip>
      <GTooltip placement="top" :delay="200">
        <button
          type="button"
          class="status-btn"
          :aria-label="t('pipeline.statusBar.zoomIn')"
          @click="emit('zoom-in')"
        >
          <RiAddLine size="15" />
        </button>
        <template #content>
          <PipelineShortcutHint :label="t('pipeline.statusBar.zoomIn')" keys="Ctrl++" />
        </template>
      </GTooltip>
      <GTooltip placement="top" :delay="200">
        <button
          type="button"
          class="status-btn"
          :aria-label="t('pipeline.statusBar.fitView')"
          @click="emit('fit-view')"
        >
          <RiFullscreenLine size="14" />
        </button>
        <template #content>
          <PipelineShortcutHint :label="t('pipeline.statusBar.fitView')" />
        </template>
      </GTooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiCircleLine,
  RiFullscreenLine,
  RiMap2Line,
  RiRadarLine,
  RiSubtractLine
} from '@remixicon/vue'

import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineTrace } from '@/stores/pipelineTrace'
import { pipelineUi } from '@/stores/pipelineUi'
import PipelineNodeSearch from './PipelineNodeSearch.vue'
import PipelineShortcutHint from './PipelineShortcutHint.vue'

const emit = defineEmits<{
  'focus-node': [graphId: string, nodeId: string]
  'zoom-in': []
  'zoom-out': []
  'reset-zoom': []
  'fit-view': []
}>()

const { t } = useI18n()
const searchRef = ref<InstanceType<typeof PipelineNodeSearch> | null>(null)
const prefs = pipelineUi.prefs
const traceState = pipelineTrace.state
const zoomPercent = computed(() => Math.round(pipelineUi.zoom.value * 100))
const nodeCount = computed(() => pipelineStore.selectedGraph.value?.nodes.length ?? 0)
const edgeCount = computed(() => pipelineStore.selectedGraph.value?.edges.length ?? 0)

function onFocusNode(graphId: string, nodeId: string): void {
  emit('focus-node', graphId, nodeId)
}

function focusSearch(): void {
  searchRef.value?.focusSearch()
}

defineExpose({ focusSearch })
</script>

<style scoped>
.status-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  height: 32px;
  padding: 0 8px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  background: rgb(var(--c-white));
  font-size: 12px;
  color: rgb(var(--c-gray-600));
}

.status-left,
.status-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.status-divider {
  width: 1px;
  height: 14px;
  background: rgb(var(--c-gray-200));
  flex: none;
}

.status-stat {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.zoom-percent {
  min-width: 44px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.status-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: rgb(var(--c-gray-600));
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}

.status-btn:hover {
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-900));
}

.status-btn--active {
  background: rgb(var(--c-blue-50));
  color: rgb(var(--c-blue-600));
}

.status-btn--active:hover {
  background: rgb(var(--c-blue-100));
  color: rgb(var(--c-blue-700));
}

.status-btn--trace {
  position: relative;
}

.status-trace-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgb(var(--c-amber-500, 245 158 11));
  animation: status-trace-breathe 1.2s ease-in-out infinite;
}

@keyframes status-trace-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .status-trace-dot {
    animation: none;
  }
}
</style>
