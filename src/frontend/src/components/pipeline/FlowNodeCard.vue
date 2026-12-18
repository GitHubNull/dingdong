<template>
  <div v-if="data.kind === 'comment'" class="flow-comment" :title="data.comment || undefined">
    <div class="flow-comment__head">
      <RiStickyNoteLine size="11" />
      <span>{{ data.label }}</span>
    </div>
    <div class="flow-comment__text">{{ data.text || t('pipeline.node.commentEmpty') }}</div>
  </div>
  <div
    v-else
    class="flow-node"
    :class="{ 'flow-node--disabled': !data.enabled }"
    :style="{ '--kind-color': meta.color, '--kind-dark': meta.dark }"
  >
    <Handle v-if="hasTarget" type="target" :position="Position.Left" class="flow-port" />
    <div class="flow-node__icon" :title="kindLabel">
      <component :is="meta.icon" size="13" />
    </div>
    <div class="flow-node__body">
      <span class="flow-node__name">{{ data.label }}</span>
      <GTooltip v-if="data.comment" :content="data.comment" placement="top" :width="240">
        <span class="flow-node__comment-mark" :aria-label="t('pipeline.node.commentField')">
          <RiMessage2Line size="11" />
        </span>
      </GTooltip>
    </div>
    <button
      v-if="data.kind === 'inject'"
      class="flow-node__trigger nodrag nopan"
      type="button"
      :title="t('pipeline.node.trigger')"
      :aria-label="t('pipeline.node.trigger')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="emit('trigger')"
    >
      <RiPlayLine size="10" />
    </button>
    <Handle v-if="hasSource" type="source" :position="Position.Right" class="flow-port" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import { RiPlayLine, RiMessage2Line, RiStickyNoteLine } from '@remixicon/vue'

import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { NODE_KIND_META, nodeHasSource, nodeHasTarget } from './nodeCatalog'

const props = defineProps<{
  data: {
    label: string
    kind: PipelineNodeKind
    enabled: boolean
    comment?: string
    text?: string
  }
}>()

const emit = defineEmits<{ (_event: 'trigger'): void }>()

const { t } = useI18n()

const meta = computed(() => NODE_KIND_META[props.data.kind])
const kindLabel = computed(() => t(`pipeline.node.kinds.${props.data.kind}`))
const hasTarget = computed(() => nodeHasTarget(props.data.kind))
const hasSource = computed(() => nodeHasSource(props.data.kind))
</script>

<style scoped>
.flow-node {
  display: flex;
  align-items: stretch;
  height: 30px;
  min-width: 104px;
  max-width: 190px;
  border: 1px solid rgb(var(--c-gray-300));
  border-radius: 4px;
  background: rgb(var(--c-white));
  box-shadow: 0 1px 2px rgb(0 0 0 / 16%);
  font-size: 12px;
  overflow: visible;
}

.flow-node__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 26px;
  color: #fff;
  background: var(--kind-dark);
  border-radius: 3px 0 0 3px;
  border-right: 1px solid rgb(0 0 0 / 12%);
}

.flow-node__body {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 4px;
  padding: 0 8px 0 7px;
  min-width: 0;
}

.flow-node__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: rgb(var(--c-gray-900));
  line-height: 1.2;
}

.flow-node__comment-mark {
  display: inline-flex;
  align-items: center;
  color: rgb(var(--c-gray-500));
  cursor: help;
}

.flow-node__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: 17px;
  height: 17px;
  margin: 0 3px 0 0;
  padding: 0;
  border: 1px solid rgb(var(--c-indigo-300, 165 180 252));
  border-radius: 50%;
  background: rgb(var(--c-white));
  color: rgb(var(--c-indigo-600, 79 70 229));
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}

.flow-node__trigger:hover {
  background: rgb(var(--c-indigo-600, 79 70 229));
  color: #fff;
}

.flow-node--disabled {
  opacity: 0.45;
}

.flow-port {
  width: 8px !important;
  height: 8px !important;
  background: rgb(var(--c-white));
  border: 1.5px solid rgb(var(--c-gray-500));
  transition: transform 0.12s ease, border-color 0.12s ease;
}

.flow-port:hover {
  transform: scale(1.4);
  border-color: rgb(var(--c-blue-600));
}

.flow-comment {
  min-width: 110px;
  max-width: 200px;
  padding: 5px 8px;
  border: 1px dashed rgb(var(--c-amber-400, 251 191 36));
  border-radius: 4px;
  background: rgb(var(--c-amber-50, 255 251 235));
  color: rgb(var(--c-amber-900, 120 53 15));
  box-shadow: 0 1px 2px rgb(0 0 0 / 8%);
  font-size: 11px;
}

.flow-comment__head {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-bottom: 2px;
  font-weight: 600;
  line-height: 1.2;
}

.flow-comment__text {
  font-size: 10px;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 56px;
  overflow: hidden;
  opacity: 0.9;
}
</style>
