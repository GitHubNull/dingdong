<template>
  <path
    :id="id"
    class="vue-flow__edge-path flow-edge__base"
    :d="path"
    :marker-end="markerEnd || undefined"
    fill="none"
  />
  <template v-if="previewVisible && !pulse">
    <path
      :key="`drag-flow-${previewSeq}`"
      class="flow-edge__flow flow-edge__flow--drag"
      :class="{
        'flow-edge__flow--drag-still': reduced,
        'flow-edge__flow--fade': previewFading
      }"
      :d="path"
      fill="none"
    />
    <path
      v-if="!reduced"
      :key="`drag-comet-${previewSeq}`"
      class="flow-edge__comet flow-edge__comet--drag"
      :class="{ 'flow-edge__comet--fade': previewFading }"
      :d="path"
      pathLength="100"
      fill="none"
    />
  </template>
  <template v-if="clickSeq > 0 && !pulse && !previewVisible">
    <path
      :key="`click-flow-${clickSeq}`"
      class="flow-edge__flow flow-edge__flow--click"
      :class="{ 'flow-edge__flow--still': reduced }"
      :style="clickStyle"
      :d="path"
      fill="none"
    />
    <path
      v-if="!reduced"
      :key="`click-comet-${clickSeq}`"
      class="flow-edge__comet flow-edge__comet--click"
      :style="clickStyle"
      :d="path"
      pathLength="100"
      fill="none"
    />
  </template>
  <template v-if="pulse">
    <path
      :key="pulse.seq"
      class="flow-edge__flow"
      :class="[
        `flow-edge__flow--${pulse.source}`,
        { 'flow-edge__flow--error': pulse.error, 'flow-edge__flow--still': reduced }
      ]"
      :style="flowStyle"
      :d="path"
      fill="none"
    />
    <path
      v-if="!reduced"
      :key="`comet-${pulse.seq}`"
      class="flow-edge__comet"
      :class="[
        `flow-edge__comet--${pulse.source}`,
        { 'flow-edge__comet--error': pulse.error }
      ]"
      :style="flowStyle"
      :d="path"
      pathLength="100"
      fill="none"
    />
  </template>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'

import { pipelineTrace, edgePulseKey, TRACE_PULSE_MS } from '@/stores/pipelineTrace'
import { bezierPath } from './edgeGeometry'
import { DRAG_PREVIEW_FADE_MS, useEdgeDragPreview } from './useEdgeDragPreview'
import { NODE_CLICK_FLOW_MS, useNodeClickFlow } from './useNodeClickFlow'
import { useReducedMotion } from './useReducedMotion'

/** 自定义连线：底边 + 流动虚线与沿线彗星亮段叠加；颜色全部走主题 token。 */
const props = defineProps<{
  id: string
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  source: string
  target: string
  markerEnd?: string
  data?: { from: string; to: string; fromPort: number }
}>()

const reduced = useReducedMotion()
const dragPreview = useEdgeDragPreview()
const clickFlow = useNodeClickFlow()
const clickSeq = computed(() => clickFlow.seqFor(props.source, props.target))
const clickStyle = computed(() => ({ '--flow-ms': `${NODE_CLICK_FLOW_MS}ms` }))
const path = computed(() =>
  bezierPath(props.sourceX, props.sourceY, props.targetX, props.targetY)
)
const pulse = computed(() => {
  const data = props.data
  if (!data) return null
  return pipelineTrace.edgePulses.get(edgePulseKey(data.from, data.fromPort, data.to)) ?? null
})
const durationMs = computed(() => (pulse.value ? TRACE_PULSE_MS[pulse.value.source] : 0))
const flowStyle = computed(() => ({ '--flow-ms': `${durationMs.value}ms` }))

const dragActive = computed(() => dragPreview.isDragging(props.source, props.target))
const previewVisible = ref(false)
const previewFading = ref(false)
const previewSeq = ref(0)
let fadeTimer: ReturnType<typeof setTimeout> | undefined

watch(dragActive, (active) => {
  if (fadeTimer) {
    clearTimeout(fadeTimer)
    fadeTimer = undefined
  }
  if (active) {
    previewSeq.value += 1
    previewVisible.value = true
    previewFading.value = false
    return
  }
  if (!previewVisible.value) return
  previewFading.value = true
  fadeTimer = setTimeout(() => {
    previewVisible.value = false
    previewFading.value = false
    fadeTimer = undefined
  }, DRAG_PREVIEW_FADE_MS)
})

onUnmounted(() => {
  if (fadeTimer) clearTimeout(fadeTimer)
})
</script>

<style scoped>
.flow-edge__flow {
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 10 6;
  animation:
    flow-edge-dash var(--flow-ms, 1400ms) linear infinite,
    flow-edge-hold var(--flow-ms, 1400ms) ease-out forwards;
  pointer-events: none;
}

.flow-edge__comet {
  stroke-width: 4.5;
  stroke-linecap: round;
  stroke-dasharray: 14 100;
  animation:
    flow-edge-comet calc(var(--flow-ms, 1400ms) / 2) linear infinite,
    flow-edge-hold var(--flow-ms, 1400ms) ease-out forwards;
  pointer-events: none;
}

.flow-edge__flow--test,
.flow-edge__comet--test {
  stroke: rgb(var(--c-blue-600));
}

.flow-edge__flow--inject,
.flow-edge__comet--inject {
  stroke: rgb(var(--c-green-600, 22 163 74));
}

.flow-edge__flow--live,
.flow-edge__comet--live {
  stroke: rgb(var(--c-amber-500, 245 158 11));
}

.flow-edge__flow--error,
.flow-edge__comet--error {
  stroke: rgb(var(--c-red-600, 220 38 38));
}

.flow-edge__comet--test {
  filter: drop-shadow(0 0 4px rgb(var(--c-blue-600) / 0.8));
}

.flow-edge__comet--inject {
  filter: drop-shadow(0 0 4px rgb(var(--c-green-600, 22 163 74) / 0.8));
}

.flow-edge__comet--live {
  filter: drop-shadow(0 0 4px rgb(var(--c-amber-500, 245 158 11) / 0.8));
}

.flow-edge__comet--error {
  filter: drop-shadow(0 0 4px rgb(var(--c-red-600, 220 38 38) / 0.8));
}

.flow-edge__flow--test {
  filter: drop-shadow(0 0 3px rgb(var(--c-blue-600) / 0.6));
}

.flow-edge__flow--inject {
  filter: drop-shadow(0 0 3px rgb(var(--c-green-600, 22 163 74) / 0.6));
}

.flow-edge__flow--live {
  filter: drop-shadow(0 0 3px rgb(var(--c-amber-500, 245 158 11) / 0.6));
}

.flow-edge__flow--error {
  filter: drop-shadow(0 0 3px rgb(var(--c-red-600, 220 38 38) / 0.6));
}

.flow-edge__flow--still {
  animation: flow-edge-hold var(--flow-ms, 1400ms) ease-out forwards;
  stroke-dasharray: none;
}

.flow-edge__flow--drag {
  stroke: rgb(var(--c-sky-500));
  filter: drop-shadow(0 0 3px rgb(var(--c-sky-500) / 0.55));
  animation: flow-edge-dash 700ms linear infinite;
}

.flow-edge__comet--drag {
  stroke: rgb(var(--c-sky-500));
  filter: drop-shadow(0 0 4px rgb(var(--c-sky-500) / 0.75));
  animation: flow-edge-comet 900ms linear infinite;
}

.flow-edge__flow--drag-still {
  stroke-dasharray: none;
  animation: none;
  opacity: 0.85;
}

.flow-edge__flow--fade,
.flow-edge__comet--fade {
  animation:
    flow-edge-dash 700ms linear infinite,
    flow-edge-fade-out 320ms ease-out forwards;
}

.flow-edge__flow--drag-still.flow-edge__flow--fade {
  animation: flow-edge-fade-out 320ms ease-out forwards;
}

.flow-edge__flow--click {
  stroke: rgb(var(--c-sky-500));
  filter: drop-shadow(0 0 3px rgb(var(--c-sky-500) / 0.55));
  animation:
    flow-edge-dash 700ms linear infinite,
    flow-edge-click-hold var(--flow-ms, 3000ms) ease-out forwards;
}

.flow-edge__comet--click {
  stroke: rgb(var(--c-sky-500));
  filter: drop-shadow(0 0 4px rgb(var(--c-sky-500) / 0.75));
  animation:
    flow-edge-comet 900ms linear infinite,
    flow-edge-click-hold var(--flow-ms, 3000ms) ease-out forwards;
}

.flow-edge__flow--click.flow-edge__flow--still {
  stroke-dasharray: none;
  animation: flow-edge-click-hold var(--flow-ms, 3000ms) ease-out forwards;
}

@keyframes flow-edge-fade-out {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

@keyframes flow-edge-dash {
  to {
    stroke-dashoffset: -32;
  }
}

@keyframes flow-edge-comet {
  from {
    stroke-dashoffset: 14;
  }
  to {
    stroke-dashoffset: -100;
  }
}

@keyframes flow-edge-hold {
  0%,
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes flow-edge-click-hold {
  0%,
  88% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .flow-edge__flow {
    animation: flow-edge-hold var(--flow-ms, 1400ms) ease-out forwards;
    stroke-dasharray: none;
  }
}
</style>
