<template>
  <TrafficPanel @send-to-repeater="handleSendToRepeater" />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import TrafficPanel from '@/components/panels/TrafficPanel.vue'
import { trafficStore } from '@/stores/traffic'
import type { RequestItem } from '@/services/api'

const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
}>()

onMounted(() => {
  const load = trafficStore.initialized.value
    ? trafficStore.refresh()
    : trafficStore.init()
  load.catch((error) => {
    console.error('流量日志加载失败:', error)
  })
})

function handleSendToRepeater(requests: RequestItem[]): void {
  emit('send-to-repeater', requests)
}
</script>
