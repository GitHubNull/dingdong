<template>
  <Teleport to="body">
    <div v-if="active" class="onboarding-tour">
      <template v-if="targetRect">
        <div class="tour-mask" :style="topMaskStyle"></div>
        <div class="tour-mask" :style="rightMaskStyle"></div>
        <div class="tour-mask" :style="bottomMaskStyle"></div>
        <div class="tour-mask" :style="leftMaskStyle"></div>
        <div class="tour-ring" :style="ringStyle" aria-hidden="true"></div>
      </template>
      <div v-else class="tour-mask tour-mask--full"></div>

      <section
        ref="cardRef"
        class="tour-card"
        :style="cardStyle"
        role="dialog"
        aria-modal="false"
        :aria-label="t('help.onboarding.ariaLabel')"
        tabindex="-1"
      >
        <div class="tour-card__progress">
          <span>{{ progressText }}</span>
          <div class="tour-dots" aria-hidden="true">
            <span
              v-for="(_, index) in stepCount"
              :key="index"
              class="tour-dot"
              :class="{ 'tour-dot--active': index === stepIndex }"
            ></span>
          </div>
        </div>
        <h2 class="tour-card__title">{{ t(`help.onboarding.steps.${step.id}.title`) }}</h2>
        <p class="tour-card__body">{{ t(bodyKey) }}</p>
        <p v-if="step.targets.length && !targetRect" class="tour-card__missing">
          {{ t('help.onboarding.targetMissing') }}
        </p>
        <div class="tour-card__actions">
          <GButton size="sm" variant="secondary" :disabled="finishing" @click="skip">
            {{ t('help.onboarding.skip') }}
          </GButton>
          <div class="tour-card__nav">
            <GButton size="sm" variant="toolbar" :disabled="isFirst || finishing" @click="previous">
              {{ t('help.onboarding.previous') }}
            </GButton>
            <GButton size="sm" variant="primary" :loading="finishing" @click="next">
              {{ isLast ? t('help.onboarding.finish') : stepIndex === 0 ? t('help.onboarding.start') : t('help.onboarding.next') }}
            </GButton>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import { onboardingStore } from '@/stores/onboarding'
import { proxyStore } from '@/stores/proxy'
import { requestsStore } from '@/stores/requests'
import { TOUR_STEPS } from './tourSteps'
import { useTourTarget } from './useTourTarget'

const { t } = useI18n()
const cardRef = ref<HTMLElement | null>(null)
const target = useTourTarget()
const viewport = ref({ width: window.innerWidth, height: window.innerHeight })

const active = computed(() => onboardingStore.active.value)
const stepIndex = computed(() => onboardingStore.stepIndex.value)
const step = computed(() => onboardingStore.currentStep.value)
const isFirst = computed(() => onboardingStore.isFirst.value)
const isLast = computed(() => onboardingStore.isLast.value)
const finishing = computed(() => onboardingStore.finishing.value)
const progressText = computed(() => onboardingStore.progressText.value)
const stepCount = TOUR_STEPS.length
const targetRect = target.rect

const bodyKey = computed(() => {
  const id = step.value.id
  if (id === 'proxy' && proxyStore.running.value) return 'help.onboarding.steps.proxy.bodyRunning'
  if (id === 'history' && requestsStore.requests.value.length === 0) return 'help.onboarding.steps.history.bodyEmpty'
  return `help.onboarding.steps.${id}.body`
})

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

const topMaskStyle = computed(() => {
  const rect = targetRect.value
  return rect ? { top: '0px', left: '0px', width: '100%', height: `${Math.max(0, rect.top)}px` } : {}
})
const bottomMaskStyle = computed(() => {
  const rect = targetRect.value
  if (!rect) return {}
  return { top: `${rect.bottom}px`, left: '0px', width: '100%', height: `${Math.max(0, viewport.value.height - rect.bottom)}px` }
})
const leftMaskStyle = computed(() => {
  const rect = targetRect.value
  if (!rect) return {}
  return { top: `${rect.top}px`, left: '0px', width: `${Math.max(0, rect.left)}px`, height: `${rect.height}px` }
})
const rightMaskStyle = computed(() => {
  const rect = targetRect.value
  if (!rect) return {}
  return { top: `${rect.top}px`, left: `${rect.right}px`, width: `${Math.max(0, viewport.value.width - rect.right)}px`, height: `${rect.height}px` }
})
const ringStyle = computed(() => {
  const rect = targetRect.value
  if (!rect) return {}
  return { top: `${rect.top - 6}px`, left: `${rect.left - 6}px`, width: `${rect.width + 12}px`, height: `${rect.height + 12}px` }
})
const cardStyle = computed(() => {
  const width = Math.max(280, Math.min(400, viewport.value.width - 32))
  const height = 260
  const gap = 14
  const rect = targetRect.value
  if (!rect) {
    return { width: `${width}px`, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
  }
  let left = rect.right + gap
  let top = rect.top
  if (viewport.value.width - rect.right < width + gap + 16) {
    if (rect.left >= width + gap + 16) left = rect.left - width - gap
    else {
      left = (viewport.value.width - width) / 2
      top = viewport.value.height - rect.bottom >= height + gap + 16 ? rect.bottom + gap : rect.top - height - gap
    }
  }
  return {
    width: `${width}px`,
    left: `${clamp(left, 16, viewport.value.width - width - 16)}px`,
    top: `${clamp(top, 16, viewport.value.height - height - 16)}px`
  }
})

function previous(): void {
  onboardingStore.previous()
}
function next(): void {
  onboardingStore.next()
}
function skip(): void {
  void onboardingStore.skip()
}
function updateViewport(): void {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
}
function onKeydown(event: KeyboardEvent): void {
  if (!active.value || event.key !== 'Escape') return
  event.preventDefault()
  skip()
}

watch([active, stepIndex], async ([isActive]) => {
  if (!isActive) {
    target.stop()
    return
  }
  await nextTick()
  target.refresh(step.value.targets)
  cardRef.value?.focus()
}, { immediate: true })

onMounted(() => {
  window.addEventListener('resize', updateViewport)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewport)
  window.removeEventListener('keydown', onKeydown)
  target.stop()
})
</script>

<style scoped>
.onboarding-tour {
  @apply fixed inset-0 z-[3000];
  pointer-events: none;
}
.tour-mask {
  @apply absolute bg-slate-950/45;
  pointer-events: auto;
}
.tour-mask--full {
  @apply inset-0;
}
.tour-ring {
  @apply absolute rounded-lg border-2 border-amber-300;
  box-shadow: 0 0 0 4px rgb(251 191 36 / 0.22), 0 0 24px rgb(245 158 11 / 0.28);
  pointer-events: none;
}
.tour-card {
  @apply fixed rounded-xl border border-gray-200 bg-white p-5 shadow-2xl outline-none;
  pointer-events: auto;
}
.tour-card__progress {
  @apply mb-3 flex items-center justify-between gap-3 text-xs font-medium text-gray-500;
}
.tour-dots {
  @apply flex items-center gap-1.5;
}
.tour-dot {
  @apply h-1.5 w-1.5 rounded-full bg-gray-300;
}
.tour-dot--active {
  @apply w-5 bg-amber-500;
}
.tour-card__title {
  @apply text-lg font-semibold text-gray-900;
}
.tour-card__body {
  @apply mt-2 text-sm leading-6 text-gray-600;
  white-space: pre-line;
}
.tour-card__missing {
  @apply mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700;
}
.tour-card__actions {
  @apply mt-5 flex items-center justify-between gap-3;
}
.tour-card__nav {
  @apply flex items-center gap-2;
}
@media (prefers-reduced-motion: no-preference) {
  .tour-ring,
  .tour-card {
    @apply transition-all duration-200;
  }
}
</style>
