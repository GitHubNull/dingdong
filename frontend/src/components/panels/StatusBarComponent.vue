<template>
  <div class="status-bar">
    <div class="status-side">
      <button
        type="button"
        class="side-toggle"
        :title="westOpen ? '收起左侧栏' : '展开左侧栏'"
        :aria-label="westOpen ? '收起左侧栏' : '展开左侧栏'"
        :aria-pressed="westOpen"
        @click="emit('toggleWest')"
      >
        <component :is="westOpen ? RiArrowLeftSLine : RiArrowRightSLine" size="16" />
      </button>
    </div>

    <div class="status-center">
      <MobileQrButton />

      <ProxyListenerControl />

      <!-- HTTP 统计 -->
      <HttpStatsDisplay />

      <!-- WebSocket 统计 -->
      <WsStatsDisplay />
    </div>

    <div class="status-side">
      <button
        type="button"
        class="side-toggle"
        :title="eastOpen ? '收起右侧栏' : '展开右侧栏'"
        :aria-label="eastOpen ? '收起右侧栏' : '展开右侧栏'"
        :aria-pressed="eastOpen"
        @click="emit('toggleEast')"
      >
        <component :is="eastOpen ? RiArrowRightSLine : RiArrowLeftSLine" size="16" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiArrowLeftSLine, RiArrowRightSLine } from '@remixicon/vue'
import ProxyListenerControl from '@/components/status/ProxyListenerControl.vue'
import MobileQrButton from '@/components/status/MobileQrButton.vue'
import HttpStatsDisplay from '@/components/status/HttpStatsDisplay.vue'
import WsStatsDisplay from '@/components/status/WsStatsDisplay.vue'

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

.status-center {
  @apply flex flex-1 items-center justify-center gap-4;
}

.side-toggle {
  @apply w-7 h-7 flex items-center justify-center rounded text-gray-400
         hover:text-gray-700 hover:bg-gray-100 transition-colors;
}
</style>
