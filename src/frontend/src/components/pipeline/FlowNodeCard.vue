<template>
  <div v-if="data.kind === 'comment'" class="flow-comment" :title="data.comment || undefined">
    <div class="flow-comment__head">
      <RiStickyNoteLine size="11" />
      <span>{{ data.label }}</span>
    </div>
    <div class="flow-comment__text">{{ data.text || t('pipeline.node.commentEmpty') }}</div>
  </div>
  <div
    v-else
    class="flow-node"
    :class="{
      'flow-node--disabled': !data.enabled,
      'flow-node--multi': ports.length > 1,
      'flow-node--boundary': isBoundary
    }"
    :style="nodeStyle"
  >
    <Handle v-if="hasTarget" type="target" :position="Position.Left" class="flow-port" />
    <div class="flow-node__icon" :title="kindLabel">
      <component :is="meta.icon" size="13" />
    </div>
    <div class="flow-node__body" :class="{ 'flow-node__body--stack': isBoundary }">
      <div class="flow-node__row">
        <span class="flow-node__name">{{ data.label }}</span>
        <GTooltip v-if="data.comment" :content="data.comment" placement="top" :width="240">
          <span class="flow-node__comment-mark" :aria-label="t('pipeline.node.commentField')">
            <RiMessage2Line size="11" />
          </span>
        </GTooltip>
      </div>
      <span v-if="boundarySubtitle" class="flow-node__sub">{{ boundarySubtitle }}</span>
    </div>
    <button
      v-if="data.kind === 'inject'"
      class="flow-node__trigger nodrag nopan"
      type="button"
      :title="t('pipeline.node.trigger')"
      :aria-label="t('pipeline.node.trigger')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="emit('trigger')"
    >
      <RiPlayLine size="10" />
    </button>
    <button
      v-else-if="data.kind === 'debug'"
      class="flow-node__live nodrag nopan"
      :class="{ 'flow-node__live--on': liveOn }"
      type="button"
      :title="t(liveOn ? 'pipeline.node.liveOff' : 'pipeline.node.liveOn')"
      :aria-label="t(liveOn ? 'pipeline.node.liveOff' : 'pipeline.node.liveOn')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="emit('toggle-live')"
    >
      <RiEyeLine v-if="liveOn" size="10" />
      <RiEyeOffLine v-else size="10" />
    </button>
    <span
      v-if="pulse"
      :key="pulse.seq"
      class="flow-node__pulse"
      :class="{ 'flow-node__pulse--error': pulse.error }"
    />
    <Handle v-if="hasSource && ports.length <= 1" type="source" :position="Position.Right" class="flow-port" />
    <template v-if="hasSource && ports.length > 1">
      <span
        v-for="port in ports"
        :key="`label-${port.port}`"
        class="flow-node__port-label"
        :style="{ top: `${portTop(port.port) - 7}px` }"
      >{{ port.label }}</span>
      <Handle
        v-for="port in ports"
        :id="port.handleId"
        :key="port.port"
        type="source"
        :position="Position.Right"
        class="flow-port flow-port--multi"
        :style="{ top: `${portTop(port.port)}px` }"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import {
  RiPlayLine,
  RiMessage2Line,
  RiStickyNoteLine,
  RiEyeLine,
  RiEyeOffLine
} from '@remixicon/vue'

import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineTrace } from '@/stores/pipelineTrace'
import { NODE_KIND_META, isBoundaryKind, nodeHasSource, nodeHasTarget } from './nodeCatalog'
import type { NodePortSpec } from './nodePorts'

const props = defineProps<{
  /** 节点 ID（轨迹脉冲查找用）。 */
  nodeId: string
  data: {
    label: string
    kind: PipelineNodeKind
    enabled: boolean
    comment?: string
    text?: string
    /** 调试节点实时监听开关态（listenLive）。 */
    live?: boolean
    ports?: NodePortSpec[]
  }
}>()

const emit = defineEmits<{ (_event: 'trigger'): void; (_event: 'toggle-live'): void }>()

const { t } = useI18n()

const meta = computed(() => NODE_KIND_META[props.data.kind])
const kindLabel = computed(() => t(`pipeline.node.kinds.${props.data.kind}`))
const hasTarget = computed(() => nodeHasTarget(props.data.kind))
const hasSource = computed(() => nodeHasSource(props.data.kind))
const isBoundary = computed(() => isBoundaryKind(props.data.kind))
const liveOn = computed(() => props.data.live === true)
/** 钩子输入节点副标题：本图钩子 · 方向，让「报文从哪进图」可见。 */
const boundarySubtitle = computed(() => {
  if (props.data.kind !== 'hookIn') return ''
  const graph = pipelineStore.selectedGraph.value
  if (!graph) return ''
  return `${t(`pipeline.hooks.${graph.hook}`)} · ${t(`pipeline.direction.${graph.direction}`)}`
})
const ports = computed(() => props.data.ports ?? [{ port: 0, label: '' }])
const nodeHeight = computed(() => {
  if (isBoundary.value) return 42
  return ports.value.length > 1 ? ports.value.length * 16 + 14 : 30
})
const nodeStyle = computed(() => ({
  '--kind-color': meta.value.color,
  '--kind-dark': meta.value.dark,
  height: `${nodeHeight.value}px`
}))

/** 端口 Handle 的垂直中心坐标（多端口节点按行均分）。 */
function portTop(port: number): number {
  return 15 + port * 16
}

const pulse = computed(() => pipelineTrace.nodePulses.get(props.nodeId) ?? null)
</script>

<style scoped>
.flow-node {
  display: flex;
  align-items: stretch;
  height: 30px;
  min-width: 104px;
  max-width: 190px;
  border: 1px solid rgb(var(--c-gray-300));
  border-radius: 4px;
  background: rgb(var(--c-white));
  box-shadow: 0 1px 2px rgb(0 0 0 / 16%);
  font-size: 12px;
  overflow: visible;
}

.flow-node--multi {
  min-width: 128px;
}

.flow-node__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 26px;
  color: #fff;
  background: var(--kind-dark);
  border-radius: 3px 0 0 3px;
  border-right: 1px solid rgb(0 0 0 / 12%);
}

.flow-node__body {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 4px;
  padding: 0 8px 0 7px;
  min-width: 0;
}

.flow-node__body--stack {
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 0;
}

.flow-node__row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.flow-node__sub {
  font-size: 10px;
  line-height: 1.2;
  color: rgb(var(--c-gray-500));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 边界锚点（钩子输入/输出）：类别色描边，标识系统维护的图出入口。 */
.flow-node--boundary {
  border-color: var(--kind-color);
  border-width: 1.5px;
}

.flow-node__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: rgb(var(--c-gray-900));
  line-height: 1.2;
}

.flow-node__comment-mark {
  display: inline-flex;
  align-items: center;
  color: rgb(var(--c-gray-500));
  cursor: help;
}

.flow-node__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: 17px;
  height: 17px;
  margin: 0 3px 0 0;
  padding: 0;
  border: 1px solid rgb(var(--c-indigo-300, 165 180 252));
  border-radius: 50%;
  background: rgb(var(--c-white));
  color: rgb(var(--c-indigo-600, 79 70 229));
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}

.flow-node__trigger:hover {
  background: rgb(var(--c-indigo-600, 79 70 229));
  color: #fff;
}

/* 调试节点尾部实时监听开关：开=绿底白眼睛，关=灰描边闭眼。 */
.flow-node__live {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: 17px;
  height: 17px;
  margin: 0 3px 0 0;
  padding: 0;
  border: 1px solid rgb(var(--c-gray-300));
  border-radius: 50%;
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-400));
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.flow-node__live:hover {
  border-color: rgb(var(--c-green-600, 22 163 74));
  color: rgb(var(--c-green-600, 22 163 74));
}

.flow-node__live--on,
.flow-node__live--on:hover {
  border-color: rgb(var(--c-green-600, 22 163 74));
  background: rgb(var(--c-green-600, 22 163 74));
  color: #fff;
}

.flow-node--disabled {
  opacity: 0.45;
}

.flow-port {
  width: 8px !important;
  height: 8px !important;
  background: rgb(var(--c-white));
  border: 1.5px solid rgb(var(--c-gray-500));
  transition: transform 0.12s ease, border-color 0.12s ease;
}

.flow-port:hover {
  transform: scale(1.4);
  border-color: rgb(var(--c-blue-600));
}

.flow-port--multi {
  right: -4px;
}

.flow-node__port-label {
  position: absolute;
  right: 6px;
  font-size: 9px;
  line-height: 14px;
  color: rgb(var(--c-gray-500));
  pointer-events: none;
  user-select: none;
}

/* 轨迹脉冲：节点外圈光环，按 seq 重挂载重启动画。 */
.flow-node__pulse {
  position: absolute;
  inset: -3px;
  border: 2px solid rgb(var(--c-blue-600));
  border-radius: 7px;
  pointer-events: none;
  animation: flow-node-pulse 0.45s ease-out forwards;
}

.flow-node__pulse--error {
  border-color: rgb(var(--c-red-600, 220 38 38));
}

@keyframes flow-node-pulse {
  from {
    opacity: 1;
    transform: scale(0.96);
  }
  to {
    opacity: 0;
    transform: scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .flow-node__pulse {
    animation: flow-node-fade 0.45s ease-out forwards;
    transform: none;
  }
}

@keyframes flow-node-fade {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

.flow-comment {
  min-width: 110px;
  max-width: 200px;
  padding: 5px 8px;
  border: 1px dashed rgb(var(--c-amber-400, 251 191 36));
  border-radius: 4px;
  background: rgb(var(--c-amber-50, 255 251 235));
  color: rgb(var(--c-amber-900, 120 53 15));
  box-shadow: 0 1px 2px rgb(0 0 0 / 8%);
  font-size: 11px;
}

.flow-comment__head {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-bottom: 2px;
  font-weight: 600;
  line-height: 1.2;
}

.flow-comment__text {
  font-size: 10px;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 56px;
  overflow: hidden;
  opacity: 0.9;
}
</style>
