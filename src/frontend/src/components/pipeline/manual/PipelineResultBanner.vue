<!-- 手动流水线结果横幅：图名/侧别/耗时/状态 + 清除结果 + 请求侧专用发送到重放 -->
<template>
  <div class="pipeline-result-banner" :class="{ 'pipeline-result-banner--noop': !entry.result.applied }">
    <div class="pipeline-result-banner__main">
      <DdPipeline size="14" class="pipeline-result-banner__icon" />
      <span class="pipeline-result-banner__title">{{ t('pipeline.manual.banner.label') }}</span>
      <span class="pipeline-result-banner__graph">{{ entry.graphName || entry.graphId }}</span>
      <span class="pipeline-result-banner__meta">
        {{ t(`pipeline.direction.${entry.side}`) }} · {{ entry.result.durationMs }} ms
      </span>
      <span
        class="pipeline-result-banner__state"
        :class="entry.result.applied ? 'pipeline-result-banner__state--applied' : 'pipeline-result-banner__state--noop'"
      >
        {{
          entry.result.applied
            ? t('pipeline.manual.banner.applied')
            : t('pipeline.manual.banner.notApplied')
        }}
      </span>
    </div>
    <div class="pipeline-result-banner__actions">
      <GButton
        v-if="type === 'request' && entry.result.ok"
        variant="primary"
        size="xs"
        @click="openBindingPicker"
      >
        {{ t('pipeline.manual.banner.sendToRepeater') }}
      </GButton>
      <GButton variant="toolbar" size="xs" @click="clear">
        {{ t('pipeline.manual.banner.clear') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdPipeline } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import type { RequestItem } from '@/services/api'
import { pipelineManual, type ManualResultEntry } from '@/stores/pipelineManual'

const props = defineProps<{
  type: 'request' | 'response'
  entry: ManualResultEntry
  source: RequestItem
}>()

const { t } = useI18n()

function clear(): void {
  pipelineManual.clearResult(props.entry.requestId, props.entry.side)
}

function openBindingPicker(): void {
  pipelineManual.openBindingDialog({
    mode: 'new',
    sourceRequest: props.source,
    result: props.entry.result,
    decryptGraphId: props.entry.graphId,
    decryptGraphName: props.entry.graphName
  })
}
</script>

<style scoped>
.pipeline-result-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 10px;
  margin: 4px 8px 0;
  border: 1px solid rgb(var(--c-purple-200, 221 214 254));
  border-radius: 6px;
  background: rgb(var(--c-purple-50, 245 243 255));
  font-size: 12px;
  color: rgb(var(--c-gray-800));
}

.pipeline-result-banner--noop {
  border-color: rgb(var(--c-amber-200));
  background: rgb(var(--c-amber-50));
}

.pipeline-result-banner__main {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.pipeline-result-banner__icon {
  color: rgb(var(--c-purple-600, 124 58 237));
  flex: none;
}

.pipeline-result-banner__title {
  font-weight: 600;
}

.pipeline-result-banner__graph {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: rgb(var(--c-purple-700, 109 40 217));
}

.pipeline-result-banner__meta {
  color: rgb(var(--c-gray-500));
}

.pipeline-result-banner__state {
  padding: 0 6px;
  border-radius: 8px;
  font-size: 11px;
  line-height: 1.5;
  border: 1px solid transparent;
}

.pipeline-result-banner__state--applied {
  color: rgb(var(--c-green-700, 21 128 61));
  background: rgb(var(--c-green-50, 240 253 244));
  border-color: rgb(var(--c-green-200, 187 247 208));
}

.pipeline-result-banner__state--noop {
  color: rgb(var(--c-amber-700));
  background: rgb(var(--c-amber-100));
  border-color: rgb(var(--c-amber-200));
}

.pipeline-result-banner__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
</style>
