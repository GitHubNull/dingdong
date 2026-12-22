<template>
  <div class="form-field">
    <span class="field-label">action</span>
    <GSelect v-model="action" :options="actionOptions" />
  </div>
  <div v-if="action === 'extract'" class="form-field">
    <span class="field-label">{{ t('pipeline.params.selector') }}</span>
    <GInput v-model="selector" :placeholder="t('pipeline.params.hint.selectorJson')" />
  </div>
  <div class="switch-row">
    <span class="field-label">many</span>
    <GSwitch v-model="many" size="small" />
  </div>
  <NodeWriteRefField v-if="action === 'extract' || action === 'pretty' || action === 'minify'" :params="() => params" param-key="output" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { boolParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const action = strProxy('action', 'pretty')
const selector = strProxy('selector')
const many = boolParam(params, 'many')
const actionOptions = optionsOf(['pretty', 'minify', 'extract', 'validate'])
</script>

<style scoped>
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
