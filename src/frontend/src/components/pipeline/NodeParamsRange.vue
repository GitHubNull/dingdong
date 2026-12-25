<template>
  <NodePropertyField :params="() => params" />
  <div class="grid">
    <div class="form-field">
      <span class="field-label">minIn</span>
      <GInput v-model="minIn" placeholder="0" />
    </div>
    <div class="form-field">
      <span class="field-label">maxIn</span>
      <GInput v-model="maxIn" placeholder="10" />
    </div>
    <div class="form-field">
      <span class="field-label">minOut</span>
      <GInput v-model="minOut" placeholder="0" />
    </div>
    <div class="form-field">
      <span class="field-label">maxOut</span>
      <GInput v-model="maxOut" placeholder="100" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.range.mode') }}</span>
    <GSelect v-model="mode" :options="modeOptions" />
  </div>
  <NodeWriteRefField :params="() => params" param-key="output" />
  <div class="switch-row">
    <span class="field-label">{{ t('pipeline.nodeParams.range.asNumber') }}</span>
    <GSwitch v-model="asNumber" size="small" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import NodePropertyField from './NodePropertyField.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { boolParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const minIn = strProxy('minIn', '0')
const maxIn = strProxy('maxIn', '10')
const minOut = strProxy('minOut', '0')
const maxOut = strProxy('maxOut', '100')
const mode = strProxy('mode', 'scaleClamp')
const asNumber = boolParam(params, 'asNumber')
const modeOptions = optionsOf(['scaleClamp', 'clamp', 'wrap'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
