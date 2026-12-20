<template>
  <GTooltip placement="bottom">
    <div
      class="ecg-monitor"
      :class="isBeating ? 'ecg-monitor--active' : 'ecg-monitor--idle'"
      role="img"
      :aria-label="ariaLabel"
      data-testid="traffic-ecg-monitor"
    >
      <svg
        class="ecg-monitor__screen"
        :viewBox="`0 0 ${ECG_WIDTH} ${ECG_HEIGHT}`"
        :width="ECG_WIDTH"
        :height="ECG_HEIGHT"
        aria-hidden="true"
      >
        <defs>
          <clipPath :id="clipId">
            <rect x="0" y="0" :width="ECG_WIDTH" :height="ECG_HEIGHT" rx="2" />
          </clipPath>
        </defs>
        <path class="ecg-monitor__grid" :d="ECG_GRID_PATH" />
        <line
          class="ecg-monitor__baseline"
          x1="0"
          :y1="ECG_BASELINE_Y"
          :x2="ECG_WIDTH"
          :y2="ECG_BASELINE_Y"
        />
        <g :clip-path="`url(#${clipId})`">
          <path
            v-for="segment in segments"
            :key="segment.id"
            :d="segment.d"
            class="ecg-monitor__trace"
            :class="`ecg-monitor__trace--${segment.direction}`"
            :opacity="segment.opacity"
          />
          <circle
            v-for="pen in pens"
            :key="pen.id"
            :cx="pen.x"
            :cy="pen.y"
            r="1.5"
            class="ecg-monitor__pen"
            :class="`ecg-monitor__pen--${pen.direction}`"
          />
        </g>
      </svg>
    </div>

    <template #content>
      <div class="ecg-tooltip">
        <div class="ecg-tooltip__title">{{ t('layout.status.ecg.title') }}</div>
        <div>{{ t('layout.status.ecg.interval', { seconds: intervalSecondsText }) }}</div>
        <div>
          {{ t('layout.status.ecg.sent', {
            count: lastSample.sentCount,
            bytes: formatEcgBytes(lastSample.sentBytes)
          }) }}
        </div>
        <div>
          {{ t('layout.status.ecg.received', {
            count: lastSample.receivedCount,
            bytes: formatEcgBytes(lastSample.receivedBytes)
          }) }}
        </div>
        <div class="ecg-tooltip__hint">{{ t('layout.status.ecg.hint') }}</div>
      </div>
    </template>
  </GTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import {
  ensureTrafficMonitorSubscription,
  sampleTrafficWindow,
  trafficMonitorIntervalMs,
  type TrafficWindowSample
} from '@/stores/trafficMonitor'
import {
  ECG_BASELINE_Y,
  ECG_GRID_PATH,
  ECG_HEIGHT,
  ECG_WIDTH,
  advanceEcgFrame,
  createEcgColumns,
  formatEcgBytes,
  pulseAmplitude,
  pulseTravelDuration,
  type EcgColumn,
  type EcgPenTip,
  type EcgPulse,
  type EcgTraceSegment
} from './ecgWaveform'

const { t } = useI18n()

const clipId = `traffic-ecg-clip-${useId()}`

const emptySample = (): TrafficWindowSample => ({
  sentCount: 0,
  sentBytes: 0,
  receivedCount: 0,
  receivedBytes: 0
})

const lastSample = ref<TrafficWindowSample>(emptySample())
const segments = ref<EcgTraceSegment[]>([])
const pens = ref<EcgPenTip[]>([])
const isBeating = ref(false)

let columns: EcgColumn[] = createEcgColumns()
let pulses: EcgPulse[] = []
let pulseSeq = 0
let lastFrameTime = 0
let rafId: number | null = null
let timer: ReturnType<typeof setInterval> | null = null

const intervalSecondsText = computed(() => (trafficMonitorIntervalMs.value / 1000).toFixed(1))
const ariaLabel = computed(() => t('layout.status.ecg.aria', { seconds: intervalSecondsText.value }))

function stopAnimation(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  pulses = []
  columns = createEcgColumns()
  segments.value = []
  pens.value = []
  isBeating.value = false
}

function animationLoop(now: number): void {
  const result = advanceEcgFrame(columns, pulses, lastFrameTime, now)
  lastFrameTime = now
  pulses = result.alive
  segments.value = result.segments
  pens.value = result.pens
  if (!result.active) {
    rafId = null
    isBeating.value = false
    return
  }
  rafId = requestAnimationFrame(animationLoop)
}

function tick(): void {
  const sample = sampleTrafficWindow()
  if (sample.sentCount === 0 && sample.receivedCount === 0) {
    if (lastSample.value.sentCount > 0 || lastSample.value.receivedCount > 0) {
      lastSample.value = sample
    }
    return
  }
  lastSample.value = sample

  const now = performance.now()
  lastFrameTime = now
  const duration = pulseTravelDuration(trafficMonitorIntervalMs.value)
  if (sample.sentCount > 0) {
    pulses.push({
      id: ++pulseSeq,
      direction: 'sent',
      startTime: now,
      duration,
      amplitude: pulseAmplitude(sample.sentCount, sample.sentBytes)
    })
  }
  if (sample.receivedCount > 0) {
    pulses.push({
      id: ++pulseSeq,
      direction: 'received',
      startTime: now,
      duration,
      amplitude: pulseAmplitude(sample.receivedCount, sample.receivedBytes)
    })
  }
  if (pulses.length > 8) pulses = pulses.slice(-8)
  isBeating.value = true
  if (rafId === null) rafId = requestAnimationFrame(animationLoop)
}

function startSampler(): void {
  if (timer !== null) clearInterval(timer)
  sampleTrafficWindow()
  timer = setInterval(tick, trafficMonitorIntervalMs.value)
}

watch(trafficMonitorIntervalMs, startSampler)

onMounted(() => {
  ensureTrafficMonitorSubscription()
  startSampler()
})

onUnmounted(() => {
  if (timer !== null) clearInterval(timer)
  stopAnimation()
})
</script>

<style scoped>
.ecg-monitor {
  /* 仪器屏固定深色底与发送蓝/响应橙黄，避免暗色主题将 blue 重映射为金、gray-900 反转为浅色 */
  --ecg-sent: 96 165 250;
  --ecg-received: 251 191 36;
  @apply inline-flex items-center justify-center rounded-md px-1.5 py-0.5 border select-none;
  background: rgb(15 23 42 / 0.96);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.ecg-monitor--active {
  border-color: rgb(var(--ecg-sent) / 0.7);
  box-shadow: 0 0 8px rgb(var(--ecg-sent) / 0.3), inset 0 0 6px rgb(var(--ecg-sent) / 0.16);
}

.ecg-monitor--idle {
  border-color: rgb(51 65 85);
}

.ecg-monitor__screen {
  display: block;
}

.ecg-monitor__grid {
  fill: none;
  stroke: rgb(148 163 184 / 0.16);
  stroke-width: 0.5;
}

.ecg-monitor__baseline {
  stroke: rgb(148 163 184 / 0.55);
  stroke-width: 1;
}

.ecg-monitor__trace {
  fill: none;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ecg-monitor__trace--sent {
  stroke: rgb(var(--ecg-sent));
  filter: drop-shadow(0 0 1.5px rgb(var(--ecg-sent) / 0.75));
}

.ecg-monitor__trace--received {
  stroke: rgb(var(--ecg-received));
  filter: drop-shadow(0 0 1.5px rgb(var(--ecg-received) / 0.75));
}

.ecg-monitor__pen--sent {
  fill: rgb(var(--ecg-sent));
  filter: drop-shadow(0 0 3px rgb(var(--ecg-sent)));
}

.ecg-monitor__pen--received {
  fill: rgb(var(--ecg-received));
  filter: drop-shadow(0 0 3px rgb(var(--ecg-received)));
}

.ecg-tooltip {
  @apply flex flex-col gap-0.5 text-xs leading-5 text-gray-200;
}

.ecg-tooltip__title {
  @apply font-medium text-white;
}

.ecg-tooltip__hint {
  @apply mt-1 text-gray-400;
}

@media (prefers-reduced-motion: reduce) {
  .ecg-monitor {
    transition: none;
  }
}
</style>
