<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.join.mode') }}</span>
    <GSelect v-model="mode" :options="modeOptions" />
  </div>
  <div v-if="mode === 'text'" class="form-field">
    <span class="field-label">separator</span>
    <GInput v-model="separator" placeholder="," />
  </div>
  <NodePropertyField v-if="mode === 'keyedObject'" :params="() => params" />
  <NodeWriteRefField :params="() => params" param-key="output" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodePropertyField from './NodePropertyField.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const mode = strProxy('mode', 'array')
const separator = strProxy('separator')
const modeOptions = optionsOf(['array', 'text', 'keyedObject'])
</script>
