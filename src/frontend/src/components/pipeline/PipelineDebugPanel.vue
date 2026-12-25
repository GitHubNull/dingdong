<template>
  <div class="debug-panel">
    <div class="debug-toolbar">
      <div class="scope-switch">
        <button
          v-for="option in scopeOptions"
          :key="option.value"
          type="button"
          class="scope-btn"
          :class="{ 'scope-btn--active': filterScope === option.value }"
          @click="filterScope = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="!totalCount"
        :title="t('pipeline.debug.clear')"
        @click="pipelineDebugStore.clear()"
      >
        <template #icon><DdDelete size="14" /></template>
        {{ t('pipeline.debug.clear') }}
      </GButton>
      <GTooltip placement="bottom" :content="t('pipeline.debug.traceHint')">
        <div class="trace-switch">
          <span class="trace-switch__label">{{ t('pipeline.debug.trace') }}</span>
          <GSwitch
            :model-value="traceState.liveEnabled"
            :loading="traceState.liveUpdating"
            size="small"
            @update:model-value="pipelineTrace.setLiveEnabled"
          />
        </div>
      </GTooltip>
    </div>
    <div class="search-wrap">
      <GInput v-model="search" :placeholder="t('pipeline.debug.searchPlaceholder')" />
      <button
        v-if="search"
        type="button"
        class="search-clear"
        :aria-label="t('pipeline.debug.clearSearch')"
        @click="search = ''"
      >
        <DdClose size="14" />
      </button>
    </div>

    <div v-if="entries.length" class="debug-list" role="list">
      <PipelineDebugEntry
        v-for="entry in entries"
        :key="entry.id"
        :entry="entry"
        :expanded="expandedId === entry.id"
        @activate="pipelineDebugStore.activate(entry)"
      />
    </div>
    <div v-else class="debug-empty">
      <DdBug size="24" />
      <div class="empty-title">{{ t('pipeline.debug.empty') }}</div>
      <div class="empty-hint">{{ t('pipeline.debug.emptyHint') }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdBug, DdClose, DdDelete } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GTooltip from 'dingdong-ui/components/feedback/GTooltip.vue'
import PipelineDebugEntry from './PipelineDebugEntry.vue'
import {
  pipelineDebugStore,
  type PipelineDebugScope
} from '@/stores/pipelineDebug'
import { pipelineTrace } from '@/stores/pipelineTrace'

const { t } = useI18n()
const entries = pipelineDebugStore.filteredEntries
const filterScope = pipelineDebugStore.filterScope
const search = pipelineDebugStore.search
const expandedId = pipelineDebugStore.expandedId
const totalCount = computed(() => pipelineDebugStore.entries.value.length)
const traceState = pipelineTrace.state

const scopeOptions = computed<{ value: PipelineDebugScope; label: string }[]>(() => [
  { value: 'all', label: t('pipeline.debug.scopeAll') },
  { value: 'selected', label: t('pipeline.debug.scopeSelected') },
  { value: 'currentGraph', label: t('pipeline.debug.scopeCurrentGraph') }
])
</script>

<style scoped>
.debug-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  padding: 10px;
  gap: 8px;
}

.debug-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.trace-switch {
  display: flex;
  align-items: center;
  gap: 6px;
}

.trace-switch__label {
  font-size: 11px;
  color: rgb(var(--c-gray-700));
}

.scope-switch {
  display: inline-flex;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  overflow: hidden;
  min-width: 0;
}

.scope-btn {
  padding: 4px 7px;
  border: none;
  background: transparent;
  color: rgb(var(--c-gray-700));
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}

.scope-btn--active {
  background: rgb(var(--c-blue-600));
  color: #fff;
}

.search-wrap {
  position: relative;
  flex-shrink: 0;
}

.search-clear {
  position: absolute;
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
}

.search-clear:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}

.debug-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.debug-empty {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  text-align: center;
  color: rgb(var(--c-gray-400));
}

.empty-title {
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--c-gray-600));
}

.empty-hint {
  font-size: 11px;
  line-height: 1.5;
  color: rgb(var(--c-gray-500));
}
</style>
