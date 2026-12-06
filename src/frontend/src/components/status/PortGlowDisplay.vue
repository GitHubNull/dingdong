<template>
  <div
    class="port-glow"
    :class="active ? 'port-glow--active' : 'port-glow--idle'"
    role="img"
    :aria-label="label"
  >
    <svg
      :width="svgWidth"
      height="24"
      :viewBox="`0 0 ${svgWidth} 36`"
      aria-hidden="true"
    >
      <g v-for="(digit, index) in digits" :key="index" :transform="`translate(${index * 25} 0)`">
        <rect
          v-for="segment in SEGMENTS"
          :key="segment.name"
          v-bind="segment.rect"
          rx="1.6"
          class="port-glow__segment"
          :class="{ 'port-glow__segment--on': isOn(digit, segment.name) }"
        />
      </g>
    </svg>
    <span v-if="extra > 0" class="port-glow__extra">+{{ extra }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

interface Props {
  port: number | null
  extra?: number
  active?: boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  extra: 0,
  active: false
})

const SEGMENTS = [
  { name: 'a', rect: { x: 3, y: 1, width: 14, height: 4 } },
  { name: 'b', rect: { x: 17, y: 3, width: 4, height: 13 } },
  { name: 'c', rect: { x: 17, y: 19, width: 4, height: 13 } },
  { name: 'd', rect: { x: 3, y: 31, width: 14, height: 4 } },
  { name: 'e', rect: { x: 1, y: 19, width: 4, height: 13 } },
  { name: 'f', rect: { x: 1, y: 3, width: 4, height: 13 } },
  { name: 'g', rect: { x: 3, y: 15, width: 14, height: 4 } }
] as const

const DIGIT_SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgecd',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g'
}

const digits = computed(() => props.port === null ? ['-'] : String(props.port).split(''))
const svgWidth = computed(() => digits.value.length * 22 + (digits.value.length - 1) * 3)

const label = computed(() => {
  if (props.port === null) return t('layout.status.port.notConfigured')
  const status = props.active ? t('layout.status.port.running') : t('layout.status.port.stopped')
  const extra = props.extra > 0 ? t('layout.status.port.extra', { count: props.extra }) : ''
  return t('layout.status.port.summary', { port: props.port, status, extra })
})

function isOn(digit: string, segment: string): boolean {
  return (DIGIT_SEGMENTS[digit] ?? '').includes(segment)
}
</script>

<style scoped>
.port-glow {
  @apply inline-flex items-center justify-center gap-1 rounded-md bg-gray-900/95 px-2 py-1 border;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.port-glow--active {
  @apply border-emerald-500/70;
  box-shadow: 0 0 10px rgba(52, 211, 153, 0.45), inset 0 0 6px rgba(16, 185, 129, 0.25);
}

.port-glow--idle {
  @apply border-gray-700;
}

.port-glow__segment {
  fill: rgb(var(--c-gray-700));
  transition: fill 0.2s ease, filter 0.2s ease;
}

.port-glow--active .port-glow__segment--on {
  fill: rgb(var(--c-green-400));
  filter: drop-shadow(0 0 2px rgba(74, 222, 128, 0.95));
}

.port-glow--idle .port-glow__segment--on {
  fill: rgb(var(--c-gray-500));
}

.port-glow__extra {
  @apply text-[10px] font-mono leading-none;
  color: rgb(var(--c-gray-500));
}

.port-glow--active .port-glow__extra {
  color: rgb(var(--c-emerald-300));
  text-shadow: 0 0 6px rgba(52, 211, 153, 0.8);
}

@media (prefers-reduced-motion: reduce) {
  .port-glow,
  .port-glow__segment {
    transition: none;
  }
}
</style>
