<template>
  <div class="ws-stats" :title="tooltip">
    <RiArrowLeftRightLine size="14" class="ws-icon" />
    <span class="ws-total">{{ totalFrames }}</span>
    <span class="ws-direction c2s" :title="t('layout.status.wsStats.c2sTitle')">↑{{ c2sFrames }}</span>
    <span class="ws-direction s2c" :title="t('layout.status.wsStats.s2cTitle')">↓{{ s2cFrames }}</span>
    <span v-if="openSessions > 0" class="ws-open" :title="t('layout.status.wsStats.openTitle', { count: openSessions })">
      {{ t('layout.status.wsStats.open', { count: openSessions }) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { RiArrowLeftRightLine } from '@remixicon/vue'
import { wsStore } from '@/stores/websocket'

const { t } = useI18n()

const totalFrames = wsStore.totalFrameCount
const c2sFrames = computed(() => wsStore.stats.value.c2sFrames)
const s2cFrames = computed(() => wsStore.stats.value.s2cFrames)
const openSessions = wsStore.openSessionCount

const tooltip = computed(() => {
  const stats = wsStore.stats.value
  return [
    t('layout.status.wsStats.tipTotal', { count: stats.totalFrames }),
    t('layout.status.wsStats.tipC2s', { count: stats.c2sFrames }),
    t('layout.status.wsStats.tipS2c', { count: stats.s2cFrames }),
    t('layout.status.wsStats.tipSessions', { open: stats.openSessions, total: stats.totalSessions })
  ].join('\n')
})
</script>

<style scoped>
.ws-stats {
  @apply inline-flex items-center gap-1.5 px-2 py-0.5 text-xs text-gray-600 select-none;
}

.ws-icon {
  @apply text-gray-400;
}

.ws-total {
  @apply font-semibold text-gray-800 tabular-nums;
}

.ws-direction {
  @apply tabular-nums;
}

.ws-direction.c2s {
  @apply text-blue-600;
}

.ws-direction.s2c {
  @apply text-green-600;
}

.ws-open {
  @apply px-1 rounded bg-emerald-50 text-emerald-700;
}
</style>
