<template>
  <div class="form-field">
    <div class="rules-head">
      <span class="field-label">{{ t('pipeline.nodeParams.timeRange.windows') }}</span>
      <GButton variant="toolbar" size="sm" :disabled="windows.length >= 8" @click="addWindow">
        <template #icon><DdPlus size="13" /></template>
        {{ t('pipeline.nodeParams.timeRange.addWindow') }}
      </GButton>
    </div>
    <div v-for="(_, index) in windows" :key="index" class="window-item">
      <GInput v-model="fieldModel(index, 'days').value" placeholder="1-5" class="window-item__days" />
      <GInput v-model="fieldModel(index, 'start').value" placeholder="09:00" class="window-item__time" />
      <span class="window-item__sep">-</span>
      <GInput v-model="fieldModel(index, 'end').value" placeholder="18:00" class="window-item__time" />
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="windows.length <= 1"
        :aria-label="t('common.delete')"
        @click="removeWindow(index)"
      >
        <template #icon><DdDelete size="13" /></template>
      </GButton>
    </div>
    <span class="field-hint">{{ t('pipeline.nodeParams.timeRange.hint') }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { arrayParam } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params } = useNodeParams()
const windows = arrayParam<Record<string, unknown>>(params, 'windows')

function fieldModel(index: number, key: string) {
  return computed({
    get: () => String(windows.value[index]?.[key] ?? ''),
    set: (raw: string) => {
      const next = [...windows.value]
      next[index] = { ...next[index], [key]: raw }
      windows.value = next
    }
  })
}

function addWindow(): void {
  windows.value = [...windows.value, { days: '', start: '09:00', end: '18:00' }]
}

function removeWindow(index: number): void {
  windows.value = windows.value.filter((_, i) => i !== index)
}
</script>

<style scoped>
.rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.window-item {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}

.window-item__days {
  width: 72px;
  flex: none;
}

.window-item__time {
  flex: 1;
  min-width: 0;
}

.window-item__sep {
  color: rgb(var(--c-gray-500));
}
</style>
