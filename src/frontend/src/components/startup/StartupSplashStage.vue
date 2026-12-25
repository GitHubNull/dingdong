<template>
  <div
    ref="stageRef"
    class="startup-stage"
    :class="[`startup-stage--${activeStyle}`, { 'startup-stage--exiting': phase === 'exiting' }]"
    :data-phase="chapter"
    :style="{ '--timeline': timelineProgress }"
    role="dialog"
    aria-modal="true"
    :aria-label="t('startupAnimation.brandName')"
    tabindex="-1"
    @click="startupAnimationStore.requestSkip()"
    @keydown.tab.prevent="cycleFocus"
  >
    <div class="startup-stage__art">
      <component :is="scenes[activeStyle]" />
    </div>
    <canvas ref="canvasRef" class="startup-stage__fx" aria-hidden="true" />
    <div class="startup-stage__controls" @click.stop>
      <span v-if="isPreview">{{ t('startupAnimation.previewBadge') }}</span>
      <button
        type="button"
        :aria-label="muted ? t('startupAnimation.unmute') : t('startupAnimation.mute')"
        :aria-pressed="muted"
        @click="startupAnimationStore.toggleMute()"
      >
        <DdMusic size="13" />
        {{ muted ? t('startupAnimation.unmute') : t('startupAnimation.mute') }}
      </button>
      <button type="button" data-testid="startup-skip-btn" @click="startupAnimationStore.requestSkip()">
        {{ t('startupAnimation.skip') }} <kbd>Esc</kbd>
      </button>
    </div>
    <div class="startup-stage__brand">
      <img :src="appIcon" alt="" />
      <span>{{ t('startupAnimation.brandName') }}</span>
      <small v-if="version">v{{ version }}</small>
    </div>
    <div class="startup-stage__whisper">
      {{ t(`startupAnimation.styles.${activeStyle}.stages.${chapter}`) }}
    </div>
    <div class="startup-stage__progress" aria-hidden="true">
      <span :style="{ width: `${visualProgress}%` }" />
    </div>
    <div class="startup-stage__status" role="status">
      {{ status }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdMusic } from '@/components/ui/icon/ddCompatIcons'
import appIcon from '@/assets/images/app-icon.png'
import { version as appVersion } from '../../../package.json'
import type { StartupAnimationStyle } from '@/services/api/settingsTypes'
import { startupAnimationStore } from '@/stores/startupAnimation'
import { styleMetaOf } from '@/stores/startupAnimationTypes'
import ModernOrganicSplash from './art/ModernOrganicSplash.vue'
import ElegantOrganicSplash from './art/ElegantOrganicSplash.vue'
import PlayfulOrganicSplash from './art/PlayfulOrganicSplash.vue'
import { drawSplashFx } from './fx/splashFxCanvas'

const scenes: Record<StartupAnimationStyle, Component> = {
  modern: ModernOrganicSplash, elegant: ElegantOrganicSplash, playful: PlayfulOrganicSplash
}
const { t } = useI18n()
const { activeStyle, phase, muted, initDone, currentTaskId, isPreview } = startupAnimationStore
const stageRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const version = appVersion
const timelineProgress = ref(0)
const chapter = computed(() => {
  if (phase.value === 'waitingInit') return 'sync'
  if (timelineProgress.value > .82) return 'ready'
  if (timelineProgress.value > .5) return 'sync'
  if (timelineProgress.value > .2) return 'scan'
  return 'boot'
})
const status = computed(() => {
  if (initDone.value) return t('startupAnimation.ready')
  if (currentTaskId.value) return t(`startupAnimation.tasks.${currentTaskId.value}`)
  return t('startupAnimation.finishingInit')
})
const visualProgress = computed(() => Math.min(initDone.value ? 100 : 98, timelineProgress.value * 100))
let raf = 0
let started = 0
let previousFocus: HTMLElement | null = null
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

function tick(now: number): void {
  const seconds = (now - started) / 1000
  const meta = styleMetaOf(activeStyle.value)
  timelineProgress.value = Math.min(1, seconds * 1000 / meta.durationMs)
  if (canvasRef.value && !reducedMotion) drawSplashFx(canvasRef.value, activeStyle.value, seconds, meta.bpm)
  raf = window.requestAnimationFrame(tick)
}
function handleEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopImmediatePropagation()
  startupAnimationStore.requestSkip()
}
function cycleFocus(event: KeyboardEvent): void {
  const buttons = [...(stageRef.value?.querySelectorAll('button') ?? [])]
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus()
}
onMounted(() => {
  previousFocus = document.activeElement as HTMLElement
  stageRef.value?.focus({ preventScroll: true })
  window.addEventListener('keydown', handleEscape, true)
  started = performance.now()
  raf = window.requestAnimationFrame(tick)
})
onUnmounted(() => {
  window.cancelAnimationFrame(raf)
  window.removeEventListener('keydown', handleEscape, true)
  previousFocus?.focus({ preventScroll: true })
})
</script>

<style src="./startupSplash.css"></style>
