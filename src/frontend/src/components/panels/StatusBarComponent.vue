<template>
  <div class="status-bar">
    <div class="status-side">
      <button
        type="button"
        class="side-toggle"
        :title="westOpen ? t('layout.status.collapseWest') : t('layout.status.expandWest')"
        :aria-label="westOpen ? t('layout.status.collapseWest') : t('layout.status.expandWest')"
        :aria-pressed="westOpen"
        @click="emit('toggleWest')"
      >
        <component :is="westOpen ? DdChevronLeft : DdChevronRight" size="16" />
      </button>
    </div>

    <div class="status-center">
      <ProjectStatusDisplay />

      <MobileQrButton />

      <ProxyListenerControl />

      <!-- HTTP 统计 -->
      <HttpStatsDisplay />

      <!-- WebSocket 统计 -->
      <WsStatsDisplay />

      <!-- 流量心电图 -->
      <TrafficEcgMonitor v-if="trafficMonitorEnabled" />
    </div>

    <div class="status-side status-side--right">
      <ThemeToggle />
      <button
        type="button"
        class="side-toggle"
        :title="eastOpen ? t('layout.status.collapseEast') : t('layout.status.expandEast')"
        :aria-label="eastOpen ? t('layout.status.collapseEast') : t('layout.status.expandEast')"
        :aria-pressed="eastOpen"
        @click="emit('toggleEast')"
      >
        <component :is="eastOpen ? DdChevronRight : DdChevronLeft" size="16" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdChevronLeft, DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import ProxyListenerControl from '@/components/status/ProxyListenerControl.vue'
import ProjectStatusDisplay from '@/components/status/ProjectStatusDisplay.vue'
import MobileQrButton from '@/components/status/MobileQrButton.vue'
import HttpStatsDisplay from '@/components/status/HttpStatsDisplay.vue'
import WsStatsDisplay from '@/components/status/WsStatsDisplay.vue'
import TrafficEcgMonitor from '@/components/status/TrafficEcgMonitor.vue'
import ThemeToggle from '@/components/common/ThemeToggle.vue'
import { trafficMonitorEnabled } from '@/stores/trafficMonitor'

const { t } = useI18n()

interface Props {
  westOpen: boolean
  eastOpen: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  toggleWest: []
  toggleEast: []
}>()
</script>

<style scoped>
.status-bar {
  @apply h-full w-full bg-white border-b border-gray-200 px-2 py-1 flex items-center justify-between text-sm;
}

.status-side {
  @apply flex w-8 shrink-0 items-center;
}

.status-side--right {
  @apply w-auto gap-2;
}

.status-center {
  @apply flex flex-1 items-center justify-center gap-4;
}

.side-toggle {
  @apply w-7 h-7 flex items-center justify-center rounded text-gray-400
         hover:text-gray-700 hover:bg-gray-100 transition-colors;
}
</style>
