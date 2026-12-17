<template>
  <div
    ref="rootElement"
    class="hex-minimap"
    :class="{ 'is-seeking': isSeeking }"
    :title="t('request.viewer.minimapTitle')"
    @pointerdown="beginSeek"
    @pointermove="moveSeek"
    @pointerup="endSeek"
    @pointercancel="endSeek"
  >
    <canvas ref="canvasElement" class="minimap-canvas" aria-hidden="true"></canvas>
    <div class="minimap-viewport" :style="viewportStyle"></div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { theme } from '@/stores/theme'
import type { HexLine } from './composables/useHexDump'
import {
  calculateMinimapViewport,
  sampledLineIndices,
  scrollTopFromMinimapPointer,
  type HexScrollMetrics
} from './composables/useHexMinimap'

interface Props {
  lines: HexLine[]
  scrollElement: HTMLElement | null | undefined
}

const { t } = useI18n()

const props = defineProps<Props>()
const rootElement = ref<HTMLElement | null>(null)
const canvasElement = ref<HTMLCanvasElement | null>(null)
const metrics = ref<HexScrollMetrics>({ scrollTop: 0, clientHeight: 0, scrollHeight: 0 })
const trackHeight = ref(0)
const viewport = computed(() => calculateMinimapViewport(metrics.value, trackHeight.value))
const viewportStyle = computed(() => ({
  top: `${viewport.value.top}px`,
  height: `${viewport.value.height}px`
}))

let observer: ResizeObserver | null = null
let attachedElement: HTMLElement | null = null
let observedTable: Element | null = null
let animationFrame = 0
const isSeeking = ref(false)

function updateMetrics() {
  animationFrame = 0
  const element = props.scrollElement
  if (element) {
    metrics.value = {
      scrollTop: element.scrollTop,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight
    }
  }
  trackHeight.value = rootElement.value?.clientHeight ?? 0
}

function scheduleMetrics() {
  if (animationFrame) return
  animationFrame = requestAnimationFrame(updateMetrics)
}

// canvas 不解析 CSS 变量，须从计算样式解析成具体 rgb() 后再绘制
function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value ? `rgb(${value})` : fallback
}

function draw() {
  const root = rootElement.value
  const canvas = canvasElement.value
  if (!root || !canvas) return
  const width = root.clientWidth
  const height = root.clientHeight
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  const context = canvas.getContext('2d')
  if (!context) return
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  const trackColor = cssColor('--c-slate-50', '#f8fafc')
  const dimColor = cssColor('--c-slate-200', '#e2e8f0')
  const dotColor = cssColor('--c-slate-400', '#94a3b8')
  context.fillStyle = trackColor
  context.fillRect(0, 0, width, height)

  const indices = sampledLineIndices(props.lines.length, height)
  const columnWidth = 3
  const columns = Math.max(1, Math.floor((width - 6) / columnWidth))
  indices.forEach((lineIndex, row) => {
    const line = props.lines[lineIndex]
    for (let column = 0; column < columns; column++) {
      const character = line.ascii[Math.min(line.byteCount - 1,
        Math.floor(column * line.byteCount / columns))]
      context.fillStyle = character === '.' ? dimColor : dotColor
      context.fillRect(3 + column * columnWidth, row, 2, 1)
    }
  })
}

function refresh() {
  draw()
  scheduleMetrics()
}

function attachScrollElement(element: HTMLElement | null | undefined) {
  attachedElement?.removeEventListener('scroll', scheduleMetrics)
  if (observedTable) observer?.unobserve(observedTable)
  attachedElement = element ?? null
  observedTable = element?.firstElementChild ?? null
  element?.addEventListener('scroll', scheduleMetrics, { passive: true })
  if (observedTable) observer?.observe(observedTable)
  nextTick(refresh)
}

function seek(event: PointerEvent) {
  const root = rootElement.value
  const element = props.scrollElement
  if (!root || !element) return
  const pointerY = event.clientY - root.getBoundingClientRect().top
  element.scrollTop = scrollTopFromMinimapPointer(pointerY, root.clientHeight, metrics.value)
  scheduleMetrics()
}

function beginSeek(event: PointerEvent) {
  if (event.button !== 0) return
  isSeeking.value = true
  rootElement.value?.setPointerCapture(event.pointerId)
  seek(event)
  event.preventDefault()
}

function moveSeek(event: PointerEvent) {
  if (isSeeking.value) seek(event)
}

function endSeek(event: PointerEvent) {
  isSeeking.value = false
  if (rootElement.value?.hasPointerCapture(event.pointerId)) {
    rootElement.value.releasePointerCapture(event.pointerId)
  }
}

watch(() => props.lines, () => nextTick(refresh))
watch(() => props.scrollElement, attachScrollElement)
watch(theme, () => nextTick(refresh))

onMounted(() => {
  observer = new ResizeObserver(refresh)
  if (rootElement.value) observer.observe(rootElement.value)
  attachScrollElement(props.scrollElement)
  refresh()
})

onBeforeUnmount(() => {
  attachedElement?.removeEventListener('scroll', scheduleMetrics)
  observer?.disconnect()
  if (animationFrame) cancelAnimationFrame(animationFrame)
})
</script>

<style scoped>
.hex-minimap {
  position: relative;
  width: 52px;
  flex: 0 0 52px;
  overflow: hidden;
  background: rgb(var(--c-slate-50));
  border-left: 1px solid rgb(var(--c-slate-200));
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.hex-minimap.is-seeking {
  cursor: grabbing;
}

.minimap-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.minimap-viewport {
  position: absolute;
  left: 2px;
  right: 2px;
  min-height: 1px;
  background: rgb(var(--c-blue-500) / 18%);
  border: 1px solid rgb(var(--c-blue-400));
  border-radius: 2px;
  box-sizing: border-box;
  pointer-events: none;
}
</style>
