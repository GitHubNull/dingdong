<template>
  <div class="proxy-listener-control">
    <GTooltip placement="bottom">
      <div class="control-stack">
        <PortGlowDisplay
          :port="primaryPort"
          :extra="extraCount"
          :active="running"
        />
        <button
          type="button"
          class="listen-btn"
          data-tour="proxy-toggle"
          :class="running ? 'listen-btn--running' : 'listen-btn--idle'"
          :disabled="busy"
          :aria-pressed="running"
          :aria-label="buttonLabel"
          :aria-busy="busy"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointerleave="onPointerLeave"
          @pointercancel="onPointerCancel"
          @click="handleClick"
          @contextmenu.prevent="openConfig"
          @keydown="handleKeydown"
        >
          <span v-if="busy" class="listen-btn__spinner" aria-hidden="true"></span>
          {{ buttonText }}
        </button>
      </div>

      <template #content>
        <div class="tooltip-body">
          <div class="tooltip-title">
            {{ running ? t('layout.status.listenerControl.running') : t('layout.status.listenerControl.stopped') }}
          </div>
          <div v-for="listener in listeners" :key="`${listener.host}:${listener.port}`" class="tooltip-line">
            {{ formatListener(listener) }}
          </div>
          <div class="tooltip-line">{{ t('layout.status.listenerControl.captured', { count: captureCount }) }}</div>
          <div class="tooltip-hint">{{ t('layout.status.listenerControl.hint') }}</div>
        </div>
      </template>
    </GTooltip>

    <p class="sr-only" aria-live="polite">{{ statusAnnouncement }}</p>

    <ListenerConfigModal v-model="configOpen" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, ref } from 'vue'
import GTooltip from 'dingdong-ui/components/feedback/GTooltip.vue'
import { useLongPress } from '@/composables/useLongPress'
import { toast } from '@/composables/useToast'
import { proxyStore } from '@/stores/proxy'
import { formatListener } from '@/utils/proxyListeners'

const { t } = useI18n()
import PortGlowDisplay from './PortGlowDisplay.vue'
import ListenerConfigModal from './ListenerConfigModal.vue'

const running = proxyStore.running
const busy = proxyStore.busy
const captureCount = proxyStore.captureCount

const configOpen = ref(false)

const listeners = computed(() => {
  const statusListeners = proxyStore.status.value?.listeners ?? []
  if (statusListeners.length > 0) return statusListeners
  return proxyStore.configured.value.map(listener => ({ ...listener, running: false }))
})

const primaryPort = computed(() => {
  if (running.value) return proxyStore.status.value?.port ?? null
  return proxyStore.configured.value[0]?.port ?? null
})

const extraCount = computed(() => Math.max(0, listeners.value.length - 1))
const buttonText = computed(() => {
  if (busy.value) return t('layout.status.listenerControl.busy')
  return running.value ? t('layout.status.listenerControl.stop') : t('layout.status.listenerControl.start')
})
const buttonLabel = computed(() => (
  running.value ? t('layout.status.listenerControl.stopTitle') : t('layout.status.listenerControl.startTitle')
))
const statusAnnouncement = computed(() => (
  t('layout.status.listenerControl.summary', { state: running.value ? t('layout.status.listenerControl.running') : t('layout.status.listenerControl.stopped'), count: listeners.value.length })
))

function openConfig() {
  configOpen.value = true
}

const {
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  consumeClick
} = useLongPress(openConfig)

async function handleClick() {
  if (consumeClick()) return
  if (busy.value) return
  try {
    await proxyStore.toggle()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && event.shiftKey) {
    event.preventDefault()
    openConfig()
  }
}

onMounted(() => {
  proxyStore.init()
})
</script>

<style scoped>
.proxy-listener-control {
  @apply flex items-center;
}

.control-stack {
  @apply flex shrink-0 flex-row items-stretch gap-1.5;
}

.listen-btn {
  @apply relative flex items-center justify-center gap-1 rounded px-2.5
         border text-[11px] font-medium leading-none whitespace-nowrap select-none
         touch-none transition-all duration-200 disabled:cursor-wait;
}

.listen-btn--idle {
  @apply border-gray-300 bg-white text-gray-600
         hover:border-emerald-400 hover:text-emerald-600;
}

.listen-btn--running {
  @apply border-emerald-500 bg-emerald-500 text-on-accent
         hover:bg-emerald-600;
  box-shadow: 0 0 10px rgba(16, 185, 129, 0.55);
}

.listen-btn:disabled {
  @apply opacity-70;
}

.listen-btn__spinner {
  @apply inline-block h-2.5 w-2.5 rounded-full border border-current border-t-transparent;
  animation: listen-spin 0.7s linear infinite;
}

.tooltip-body {
  @apply flex flex-col gap-0.5 text-xs leading-5;
}

.tooltip-title {
  @apply font-medium text-on-accent;
}

.tooltip-line {
  @apply font-mono text-gray-200;
}

.tooltip-hint {
  @apply mt-1 text-gray-400;
}

@keyframes listen-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .listen-btn,
  .listen-btn__spinner {
    animation: none;
    transition: none;
  }
}
</style>
