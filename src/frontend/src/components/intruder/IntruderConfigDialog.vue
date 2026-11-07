<template>
  <GModal
    :model-value="modelValue"
    :title="title"
    size="xlarge"
    :width="1000"
    :height="680"
    compact
    body-class="g-modal__body--flush"
    :close-on-escape="!nestedOpen"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header-actions>
      <span class="estimate">预计请求 {{ estimate.toLocaleString() }} 次</span>
    </template>

    <GTabs v-model="tab" :tabs="tabs" compact class="config-tabs">
      <div class="tab-body">
        <IntruderPayloadsPanel
          v-if="tab === 'payloads' && target"
          :sets="target.payloadSets"
          :set-count="Math.max(1, target.payloadSets.length)"
          :position-count="positionLabels.length"
          :attack-type="target.attackType"
          :position-labels="positionLabels"
          :running="running"
          @update:sets="handleSets"
        />
        <div v-else-if="tab === 'payloads'" class="empty">
          请先从 HTTP 历史 / 流量日志 / 报文详情发送攻击目标
        </div>
        <IntruderResourcePoolPanel v-else-if="tab === 'pool'" :running="running" />
        <IntruderSettingsPanel v-else :running="running" />
      </div>
    </GTabs>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import GModal from '@/components/ui/feedback/GModal.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import IntruderPayloadsPanel from './IntruderPayloadsPanel.vue'
import IntruderResourcePoolPanel from './IntruderResourcePoolPanel.vue'
import IntruderSettingsPanel from './IntruderSettingsPanel.vue'
import { useNestedModalGuard } from './useNestedModalGuard'
import { markersFromText, parseTemplate } from './templateMarkers'
import { estimateSetSize } from './payloadGenerators'
import { variantCount } from '@/services/api'
import type { PayloadSetConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'
import { intruderTargetsStore } from '@/stores/intruderTargets'

defineProps<{
  modelValue: boolean
  running: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const settings = useIntruderSettings()
const target = intruderTargetsStore.selectedTarget
const tab = ref<'payloads' | 'pool' | 'settings'>('payloads')
const { nestedOpen } = useNestedModalGuard()

const tabs = [
  { name: 'payloads', label: '载荷 Payloads' },
  { name: 'pool', label: '资源池 Resource pool' },
  { name: 'settings', label: '设置 Settings' }
]

const title = computed(() => {
  const meta = target.value?.meta
  if (!meta) return '攻击配置'
  const path = `${meta.host}${meta.path}`
  const short = path.length > 56 ? `${path.slice(0, 56)}…` : path
  return `攻击配置 — ${short}`
})

const positionLabels = computed(() =>
  markersFromText(target.value?.templateText ?? '').map((marker) =>
    (target.value?.templateText ?? '').slice(marker.start, marker.end).replace(/§/g, '')
  )
)

const estimate = computed(() => {
  const active = target.value
  if (!active) return 0
  const positions = parseTemplate(active.templateText).positions.length
  const sizes = active.payloadSets.map(estimateSetSize)
  if (!positions || sizes.some((size) => size === 0)) return 0
  const total = variantCount(active.attackType, positions, sizes)
  return total + (settings.attackResults.value.baseline ? 1 : 0)
})

function handleSets(sets: PayloadSetConfig[]): void {
  const active = target.value
  if (active) intruderTargetsStore.setPayloadSets(active.id, sets)
}
</script>

<style scoped>
.estimate {
  @apply ml-4 text-xs text-gray-500 whitespace-nowrap;
}

.config-tabs {
  height: 100%;
}

.config-tabs :deep(.g-tabs__content) {
  overflow: hidden;
}

.tab-body {
  height: 100%;
  min-height: 0;
}

.empty {
  @apply h-full flex items-center justify-center text-xs text-gray-400;
}
</style>
