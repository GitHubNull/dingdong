<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.filter.mode') }}</span>
    <GSelect v-model="mode" :options="modeOptions" />
  </div>
  <NodePropertyField :params="() => params" />
  <template v-if="mode === 'condition'">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.nodeParams.filter.rule') }}</span>
      <NodeConditionEditor v-model="ruleModel" />
    </div>
  </template>
  <span v-else class="field-hint">{{ t('pipeline.nodeParams.filter.dedupeHint') }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodeConditionEditor from './NodeConditionEditor.vue'
import NodePropertyField from './NodePropertyField.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const mode = strProxy('mode', 'condition')
const modeOptions = optionsOf(['condition', 'dedupe'])
const ruleModel = computed({
  get: () => (params.value.rule as Record<string, unknown>) ?? {},
  set: (value: Record<string, unknown>) => {
    params.value.rule = value
  }
})
</script>
