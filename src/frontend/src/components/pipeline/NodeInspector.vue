<template>
  <div class="node-inspector">
    <template v-if="node">
      <div class="inspector-head">
        <span class="inspector-kind">{{ t(`pipeline.node.kinds.${node.kind}`) }}</span>
        <div class="inspector-actions">
          <GButton
            variant="toolbar"
            size="sm"
            :title="t('pipeline.node.help')"
            :aria-label="t('pipeline.node.help')"
            @click="openHelp"
          >
            <template #icon><RiQuestionLine size="14" /></template>
          </GButton>
          <GButton variant="toolbar" size="sm" @click="removeNode">
            {{ t('pipeline.node.delete') }}
          </GButton>
        </div>
      </div>
      <div class="form-field">
        <span class="field-label">{{ t('pipeline.node.name') }}</span>
        <GInput :model-value="node.name" @update:model-value="node.name = String($event)" />
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('pipeline.node.enabled') }}</span>
          <GSwitch v-model="node.enabled" size="small" />
        </div>
      </div>
      <div v-if="node.kind !== 'comment'" class="form-field">
        <span class="field-label">{{ t('pipeline.node.commentField') }}</span>
        <GTextarea
          v-model="commentNote"
          :rows="2"
          :placeholder="t('pipeline.node.commentPlaceholder')"
        />
      </div>

      <NodeParamsInject v-if="node.kind === 'inject'" />
      <NodeParamsDebug v-else-if="node.kind === 'debug'" />
      <NodeParamsComment v-else-if="node.kind === 'comment'" />
      <NodeParamsExtract v-else-if="node.kind === 'extract' || node.kind === 'template'" />
      <NodeParamsCodec v-else-if="node.kind === 'decode' || node.kind === 'encode'" />
      <NodeParamsCrypto v-else-if="node.kind === 'decrypt' || node.kind === 'encrypt'" />
      <NodeParamsHash v-else-if="node.kind === 'hash'" />
      <NodeParamsGo v-else-if="node.kind === 'goScript'" />
    </template>
    <div v-else class="inspector-empty">
      <span class="field-hint">{{ t('pipeline.node.noSelection') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiQuestionLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GTextarea from '@/components/ui/basic/GTextarea.vue'
import { pipelineStore } from '@/stores/pipeline'
import NodeParamsCodec from './NodeParamsCodec.vue'
import NodeParamsComment from './NodeParamsComment.vue'
import NodeParamsCrypto from './NodeParamsCrypto.vue'
import NodeParamsDebug from './NodeParamsDebug.vue'
import NodeParamsExtract from './NodeParamsExtract.vue'
import NodeParamsGo from './NodeParamsGo.vue'
import NodeParamsHash from './NodeParamsHash.vue'
import NodeParamsInject from './NodeParamsInject.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { node, commentNote, removeNode } = useNodeParams()

function openHelp(): void {
  if (node.value) pipelineStore.openHelp(`node-${node.value.kind}`)
}
</script>

<style scoped>
.node-inspector {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  overflow-y: auto;
}

.inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.inspector-kind {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--c-gray-500));
}

.inspector-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.inspector-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: rgb(var(--c-gray-500));
}

.node-inspector :deep(.form-field) {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.node-inspector :deep(.field-label) {
  font-size: 12px;
  color: rgb(var(--c-gray-700));
}

.node-inspector :deep(.field-hint) {
  font-size: 11px;
  color: rgb(var(--c-gray-500));
  line-height: 1.45;
}

.node-inspector :deep(.switch-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
