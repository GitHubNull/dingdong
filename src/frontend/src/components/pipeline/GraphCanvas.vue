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
        <FlowNodeCard :data="nodeProps.data" @trigger="triggerInject(nodeProps.id)" />
      </template>
    </VueFlow>
    <PipelineContextMenu
      :show="menu.show"
      :x="menu.x"
      :y="menu.y"
      :target="menu.target"
      :node-enabled="menu.nodeEnabled"
      :can-paste="hasPaste"
      @close="menu.show = false"
      @action="onMenuAction"
      @add-node="onMenuAddNode"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { VueFlow } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/minimap/dist/style.css'

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineUi } from '@/stores/pipelineUi'
import FlowNodeCard from './FlowNodeCard.vue'
import { NODE_KIND_META } from './nodeCatalog'
import PipelineContextMenu from './PipelineContextMenu.vue'
import { usePipelineCanvas } from './usePipelineCanvas'

const { t } = useI18n()
const uiPrefs = pipelineUi.prefs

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
  triggerInject
} = usePipelineCanvas()

defineExpose({ addNode, zoomIn, zoomOut, resetZoom, fitView, focusNode })
</script>

<style scoped>
.pipeline-canvas {
  flex: 1;
  min-height: 0;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  overflow: hidden;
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
