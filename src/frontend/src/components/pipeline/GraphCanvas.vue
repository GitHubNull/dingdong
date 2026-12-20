<template>
  <div ref="canvasRef" class="pipeline-canvas">
    <VueFlow
      v-model:nodes="flowNodes"
      v-model:edges="flowEdges"
      class="pipeline-flow"
      :delete-key-code="null"
      :zoom-on-scroll="false"
      :selection-key-code="'Shift'"
      :min-zoom="0.3"
      :max-zoom="2"
      fit-view-on-init
      @connect="onConnect"
      @node-click="onNodeClick"
      @node-double-click="onNodeDoubleClick"
      @pane-click="onPaneClick"
      @node-drag-start="onNodeDragStart"
      @node-drag-stop="onNodeDragStop"
      @node-context-menu="onNodeContextMenu"
      @edge-context-menu="onEdgeContextMenu"
      @pane-context-menu="onPaneContextMenu"
      @nodes-change="onNodesChange"
      @edges-change="onEdgesChange"
      @drop="(e) => onDrop(e as DragEvent)"
      @dragover.prevent
    >
      <Background :gap="20" :size="1.2" pattern-color="rgb(var(--c-gray-300))" />
      <MiniMap
        v-if="uiPrefs.showMinimap"
        :width="190"
        :height="126"
        :node-color="minimapNodeColor"
        :node-border-radius="3"
        :node-stroke-width="0"
        :mask-border-radius="4"
        mask-color="rgb(110 120 140 / 0.28)"
        pannable
        zoomable
        :aria-label="t('pipeline.statusBar.minimap')"
      />
      <template #node-default="nodeProps">
        <FlowNodeCard
          :node-id="nodeProps.id"
          :data="nodeProps.data"
          @trigger="triggerInject(nodeProps.id)"
          @toggle-live="toggleDebugLive(nodeProps.id)"
        />
      </template>
      <template #edge-pipeline="edgeProps">
        <FlowEdge v-bind="edgeProps" />
      </template>
    </VueFlow>
    <button
      type="button"
      class="canvas-hook-entry nodrag nopan"
      :title="t('pipeline.hookMap.entryHint')"
      :aria-label="t('pipeline.hookMap.entryHint')"
      @click="hookMapVisible = true"
    >
      <DdMap size="14" />
      <span class="canvas-hook-entry__dot" :style="{ background: HOOK_COLORS[graph.hook] }" />
      <span class="canvas-hook-entry__hook">{{ t(`pipeline.hooks.${graph.hook}`) }}</span>
      <span v-if="!isManualGraph" class="canvas-hook-entry__steps" aria-hidden="true">
        <span
          v-for="step in hookSteps"
          :key="step.hook"
          class="canvas-hook-entry__step"
          :class="{
            'canvas-hook-entry__step--active': step.hook === graph.hook,
            'canvas-hook-entry__step--passed': isStepPassed(step, lifecycleHook)
          }"
        />
      </span>
      <span class="canvas-hook-entry__label">{{ t('pipeline.hookMap.entry') }}</span>
    </button>
    <button
      v-if="traceState.liveEnabled"
      type="button"
      class="canvas-trace-badge nodrag nopan"
      :title="t('pipeline.debug.traceHint')"
      @click="pipelineTrace.setLiveEnabled(false)"
    >
      <span class="canvas-trace-badge__dot" />
      {{ t('pipeline.debug.traceLiveOn') }}
    </button>
    <PipelineContextMenu
      :show="menu.show"
      :x="menu.x"
      :y="menu.y"
      :target="menu.target"
      :node-kind="menu.nodeKind"
      :node-enabled="menu.nodeEnabled"
      :can-paste="hasPaste"
      @close="menu.show = false"
      @action="onMenuAction"
      @add-node="onMenuAddNode"
    />
    <PipelineHookMapDialog v-model="hookMapVisible" :graph="graph" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueFlow } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import { DdMap } from '@/components/ui/icon/ddCompatIcons'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/minimap/dist/style.css'

import type { LifecycleHook, PipelineGraph, PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineTrace } from '@/stores/pipelineTrace'
import { pipelineUi } from '@/stores/pipelineUi'
import FlowEdge from './FlowEdge.vue'
import FlowNodeCard from './FlowNodeCard.vue'
import { HOOK_COLORS, NODE_KIND_META } from './nodeCatalog'
import { HOOK_MAP_STEPS, isStepPassed } from './hookMap'
import PipelineContextMenu from './PipelineContextMenu.vue'
import PipelineHookMapDialog from './PipelineHookMapDialog.vue'
import { usePipelineCanvas } from './usePipelineCanvas'

const props = defineProps<{ graph: PipelineGraph }>()

const isManualGraph = computed(() => props.graph.hook === 'manual')
const lifecycleHook = computed<LifecycleHook>(() =>
  props.graph.hook === 'manual' ? 'preSend' : props.graph.hook
)

const { t } = useI18n()
const uiPrefs = pipelineUi.prefs
const traceState = pipelineTrace.state
const hookSteps = HOOK_MAP_STEPS
const hookMapVisible = ref(false)

function minimapNodeColor(node: { data?: unknown }): string {
  const kind = (node.data as { kind?: PipelineNodeKind } | undefined)?.kind
  return kind && NODE_KIND_META[kind] ? NODE_KIND_META[kind].dark : '#94a3b8'
}

const {
  canvasRef,
  flowNodes,
  flowEdges,
  menu,
  hasPaste,
  onConnect,
  onNodeClick,
  onNodeDoubleClick,
  onPaneClick,
  onNodeDragStart,
  onNodeDragStop,
  onNodeContextMenu,
  onEdgeContextMenu,
  onPaneContextMenu,
  onMenuAction,
  onMenuAddNode,
  onNodesChange,
  onEdgesChange,
  onDrop,
  addNode,
  zoomIn,
  zoomOut,
  resetZoom,
  fitView,
  focusNode,
  triggerInject,
  toggleDebugLive
} = usePipelineCanvas()

defineExpose({ addNode, zoomIn, zoomOut, resetZoom, fitView, focusNode })
</script>

<style scoped>
.pipeline-canvas {
  position: relative;
  flex: 1;
  min-height: 0;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  overflow: hidden;
}

.canvas-hook-entry {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 999px;
  background: rgb(var(--c-white) / 0.94);
  color: rgb(var(--c-gray-700));
  font-size: 11px;
  line-height: 1.4;
  cursor: pointer;
  box-shadow: 0 1px 3px rgb(0 0 0 / 10%);
  transition: border-color 0.15s ease, color 0.15s ease;
}

.canvas-hook-entry:hover {
  border-color: rgb(var(--c-blue-400));
  color: rgb(var(--c-blue-700));
}

.canvas-hook-entry__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.canvas-hook-entry__hook {
  font-weight: 600;
  color: rgb(var(--c-gray-900));
}

.canvas-hook-entry__steps {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.canvas-hook-entry__step {
  width: 8px;
  height: 4px;
  border-radius: 2px;
  background: rgb(var(--c-gray-200));
}

.canvas-hook-entry__step--passed {
  background: rgb(var(--c-gray-400));
}

.canvas-hook-entry__step--active {
  width: 14px;
  background: rgb(var(--c-blue-600));
}

.canvas-hook-entry__label {
  padding-left: 4px;
  border-left: 1px solid rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-500));
}

.canvas-trace-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border: 1px solid rgb(var(--c-amber-500, 245 158 11) / 0.45);
  border-radius: 999px;
  background: rgb(var(--c-amber-50, 255 251 235) / 0.92);
  color: rgb(var(--c-amber-700, 180 83 9));
  font-size: 11px;
  line-height: 1.4;
  cursor: pointer;
  box-shadow: 0 1px 3px rgb(0 0 0 / 10%);
}

.canvas-trace-badge__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgb(var(--c-amber-500, 245 158 11));
  animation: canvas-trace-breathe 1.2s ease-in-out infinite;
}

@keyframes canvas-trace-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .canvas-trace-badge__dot {
    animation: none;
  }
}

/* vue-flow 容器自带白底，暗色下须跟主题页面底色。 */
.pipeline-flow {
  background: rgb(var(--c-page));
  height: 100%;
}

/* 去掉 vue-flow 默认节点的外框/底色/内边距/固定宽度，自定义卡片全权渲染（否则双重描边）。 */
.pipeline-flow :deep(.vue-flow__node-default) {
  width: auto;
  background: transparent;
  border: none;
  padding: 0;
  border-radius: 0;
  box-shadow: none;
}

/* 选中节点：类别色光晕（vue-flow 会给选中节点加 .selected）。 */
.pipeline-flow :deep(.vue-flow__node.selected .flow-node) {
  border-color: var(--kind-color);
  box-shadow: 0 0 0 1.5px var(--kind-color), 0 1px 4px rgb(0 0 0 / 18%);
}

.pipeline-flow :deep(.vue-flow__node.selected .flow-comment) {
  border-color: rgb(var(--c-amber-500, 245 158 11));
  border-style: solid;
}

/* 连线：加粗灰线，选中主题色，拖拽预告虚线。 */
.pipeline-flow :deep(.vue-flow__edge-path) {
  stroke: rgb(var(--c-gray-400));
  stroke-width: 2;
}

.pipeline-flow :deep(.vue-flow__edge.selected .vue-flow__edge-path) {
  stroke: rgb(var(--c-blue-600));
  stroke-width: 2.5;
}

.pipeline-flow :deep(.vue-flow__edge:hover .vue-flow__edge-path) {
  stroke: rgb(var(--c-blue-600));
}

.pipeline-flow :deep(.vue-flow__connection-path) {
  stroke: rgb(var(--c-blue-600));
  stroke-width: 2;
  stroke-dasharray: 5 3;
}

/* 导航器（小地图）跟主题：白卡底 + 主题边框，暗色自动重映射。 */
.pipeline-flow :deep(.vue-flow__minimap) {
  background: rgb(var(--c-white));
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 1px 4px rgb(0 0 0 / 16%);
}

.pipeline-flow :deep(.vue-flow__minimap-mask) {
  stroke: rgb(var(--c-gray-400));
  stroke-width: 1.5;
}
</style>
