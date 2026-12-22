<template>
  <div class="pipeline-view">
    <PipelineToolbar
      @new-graph="addGraph()"
      @test-run="testRunVisible = true"
      @scripts="scriptManagerVisible = true"
      @import="transferRef?.openImport()"
      @export="transferRef?.openExport()"
    />

    <div v-if="config.graphs.length === 0" class="pipeline-empty">
      <GEmpty :description="t('pipeline.empty.title')">
        <template #actions>
          <GEmptyAction :icon="DdPlus" :label="t('pipeline.empty.action')" @click="addGraph()" />
        </template>
      </GEmpty>
    </div>

    <template v-else>
      <div
        class="pipeline-body"
        :class="{
          'pipeline-body--left-collapsed': uiPrefs.leftCollapsed,
          'pipeline-body--right-collapsed': uiPrefs.rightCollapsed
        }"
      >
        <aside class="side-pane side-pane--left">
          <div v-show="!uiPrefs.leftCollapsed" class="pane-inner pane-inner--left">
            <PipelineSidebar @add-node="addNodeByClick" @add-graph="addGraph" />
          </div>
          <div class="pane-toggle pane-toggle--left">
            <PipelineSidebarToggle
              side="left"
              :collapsed="uiPrefs.leftCollapsed"
              @toggle="pipelineUi.toggleLeft()"
            />
          </div>
        </aside>

        <GraphCanvas
          v-if="selectedGraph"
          ref="canvasRef"
          :key="selectedGraph.id"
          :graph="selectedGraph"
        />
        <div v-else class="canvas-placeholder">
          <span>{{ t('pipeline.empty.selectGraph') }}</span>
        </div>

        <aside class="side-pane side-pane--right">
          <div v-show="!uiPrefs.rightCollapsed" class="pane-inner pane-inner--right">
            <PipelineRightPanel />
          </div>
          <div class="pane-toggle pane-toggle--right">
            <PipelineSidebarToggle
              side="right"
              :collapsed="uiPrefs.rightCollapsed"
              shortcut="Ctrl+Space"
              @toggle="pipelineUi.toggleRight()"
            />
          </div>
        </aside>
      </div>

      <PipelineStatusBar
        ref="statusBarRef"
        @focus-node="focusSearchResult"
        @zoom-in="zoomInCanvas"
        @zoom-out="zoomOutCanvas"
        @reset-zoom="resetZoomCanvas"
        @fit-view="fitCanvas"
      />
    </template>

    <ScriptManager v-model="scriptManagerVisible" />
    <TestRunPanel ref="testRunRef" v-model="testRunVisible" />
    <PipelineTransferDialog ref="transferRef" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import GraphCanvas from '@/components/pipeline/GraphCanvas.vue'
import PipelineSidebar from '@/components/pipeline/PipelineSidebar.vue'
import PipelineSidebarToggle from '@/components/pipeline/PipelineSidebarToggle.vue'
import PipelineStatusBar from '@/components/pipeline/PipelineStatusBar.vue'
import PipelineToolbar from '@/components/pipeline/PipelineToolbar.vue'
import PipelineRightPanel from '@/components/pipeline/PipelineRightPanel.vue'
import PipelineTransferDialog from '@/components/pipeline/PipelineTransferDialog.vue'
import ScriptManager from '@/components/pipeline/ScriptManager.vue'
import TestRunPanel from '@/components/pipeline/TestRunPanel.vue'
import { isEditableTarget } from '@/components/pipeline/useCanvasShortcuts'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineDebugStore } from '@/stores/pipelineDebug'
import { pipelineTrace } from '@/stores/pipelineTrace'
import { pipelineUi } from '@/stores/pipelineUi'
import {
  type HookPoint,
  type PipelineNodeKind
} from '@/services/api/pipelineTypes'
import { createGraph } from './graphOps'

const { t } = useI18n()
const config = pipelineStore.config
const selectedGraph = pipelineStore.selectedGraph
const uiPrefs = pipelineUi.prefs

const canvasRef = ref<InstanceType<typeof GraphCanvas> | null>(null)
const statusBarRef = ref<InstanceType<typeof PipelineStatusBar> | null>(null)
const testRunRef = ref<InstanceType<typeof TestRunPanel> | null>(null)
const transferRef = ref<InstanceType<typeof PipelineTransferDialog> | null>(null)
const scriptManagerVisible = ref(false)
const testRunVisible = ref(false)

onMounted(() => {
  pipelineStore.ensureLoaded()
  pipelineStore.ensureGoAvailable()
  pipelineDebugStore.start()
  pipelineTrace.start()
  window.addEventListener('keydown', onGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
})

watch(
  () => pipelineStore.selectedGraphId.value,
  () => pipelineTrace.clear()
)

function addGraph(hook?: HookPoint): void {
  const targetHook = hook ?? selectedGraph.value?.hook ?? 'preDisplay'
  const graph = createGraph(
    config.value,
    targetHook,
    t(`pipeline.hooks.${targetHook}`)
  )
  pipelineStore.selectGraph(graph.id)
}

function addNodeByClick(kind: PipelineNodeKind): void {
  canvasRef.value?.addNode(kind)
}

function zoomInCanvas(): void {
  canvasRef.value?.zoomIn()
}
function zoomOutCanvas(): void {
  canvasRef.value?.zoomOut()
}
function resetZoomCanvas(): void {
  canvasRef.value?.resetZoom()
}
function fitCanvas(): void {
  canvasRef.value?.fitView()
}

async function focusSearchResult(graphId: string, nodeId: string): Promise<void> {
  if (pipelineStore.selectedGraphId.value !== graphId) {
    pipelineStore.selectGraph(graphId)
  }
  pipelineStore.selectNode(nodeId)
  await nextTick()
  canvasRef.value?.focusNode(nodeId)
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing) return
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 'f' && !event.shiftKey) {
    if (document.querySelector('.g-modal-overlay')) return
    event.preventDefault()
    statusBarRef.value?.focusSearch()
    return
  }
  if ((event.code === 'Space' || event.key === ' ') && !event.shiftKey) {
    if (isEditableTarget(event.target) || document.querySelector('.g-modal-overlay')) return
    event.preventDefault()
    pipelineUi.toggleRight()
    return
  }
  if (event.shiftKey) return
  if (key === 's') {
    event.preventDefault()
    if (pipelineStore.dirty.value && !pipelineStore.saving.value) void pipelineStore.save()
    return
  }
  if (key !== 'enter') return
  if (isEditableTarget(event.target)) return
  if (!selectedGraph.value) return
  if (document.querySelector('.g-modal-overlay') && !testRunVisible.value) return
  event.preventDefault()
  testRunVisible.value = true
  testRunRef.value?.runFromShortcut()
}
</script>

<style scoped>
.pipeline-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 10px;
  padding: 10px;
}

.pipeline-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pipeline-body {
  --pane-left: 230px;
  --pane-right: 350px;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: var(--pane-left) minmax(0, 1fr) var(--pane-right);
}

.pipeline-body--left-collapsed {
  --pane-left: 0px;
}

.pipeline-body--right-collapsed {
  --pane-right: 0px;
}

.side-pane {
  position: relative;
  z-index: 2;
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.pane-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.pane-inner > * {
  flex: 1;
  min-height: 0;
}

.pane-inner--left {
  padding-right: 10px;
}

.pane-inner--right {
  padding-left: 10px;
}

.pane-toggle {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 5;
  line-height: 0;
}

.pane-toggle--left {
  right: -8px;
}

.pane-toggle--right {
  left: -8px;
}

/* 参考 Node-RED：把手平时隐藏，鼠标靠近侧栏（或悬停/聚焦把手本身）才浮现。 */
.side-pane:hover :deep(.sidebar-toggle__btn) {
  opacity: 1;
}

.canvas-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed rgb(var(--c-gray-200));
  border-radius: 8px;
  color: rgb(var(--c-gray-500));
  font-size: 12px;
}
</style>
