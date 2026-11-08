<template>
  <div class="flex flex-col h-full min-h-0 bg-gray-50">
    <!-- 标题栏（紧凑） -->
    <div class="log-header">
      <div class="flex items-center gap-1.5 min-w-0">
        <RiFileTextLine class="w-4 h-4 text-primary-600 shrink-0" />
        <h2 class="text-sm font-semibold text-gray-800 truncate">{{ t('log.module.title') }}</h2>
        <span
          class="status-dot"
          :class="logsStore.recording.value ? 'recording' : ''"
          :title="logsStore.recording.value ? t('log.module.recording') : t('log.module.notRecording')"
        />
      </div>
      <span class="text-xs text-gray-400 tabular-nums shrink-0">
        {{ t('log.module.count', { count: logsStore.recordCount.value.toLocaleString() }) }}
      </span>
    </div>

    <LogToolbar />

    <!-- 日志显示区：填满剩余空间 -->
    <div class="flex-1 min-h-0 flex flex-col">
      <LogView />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onActivated, onDeactivated, onMounted, onUnmounted } from 'vue'
import { RiFileTextLine } from '@remixicon/vue'
import { logsStore } from '@/stores/logs'
import LogToolbar from './log/LogToolbar.vue'

const { t } = useI18n()
import LogView from './log/LogView.vue'

onMounted(() => {
  logsStore.startPolling()
})

onActivated(() => {
  logsStore.startPolling()
})

onDeactivated(() => {
  logsStore.stopPolling()
})

onUnmounted(() => {
  logsStore.stopPolling()
})
</script>

<style scoped>
.log-header {
  @apply flex items-center justify-between px-2 py-1 bg-white border-b border-gray-200 shrink-0;
}
.status-dot {
  @apply w-2 h-2 rounded-full bg-gray-300;
}
.status-dot.recording {
  @apply bg-danger-500 animate-pulse;
}
</style>
