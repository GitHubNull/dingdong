<template>
  <div class="form-field">
    <span class="field-label">action</span>
    <GSelect v-model="action" :options="actionOptions" />
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">delimiter</span>
      <GSelect v-model="delimiter" :options="delimiterOptions" />
    </div>
    <div class="form-field">
      <span class="field-label">trim</span>
      <GSwitch v-model="trim" size="small" class="switch-inline" />
    </div>
  </div>
  <div class="switch-row">
    <span class="field-label">hasHeader</span>
    <GSwitch v-model="hasHeader" size="small" />
  </div>
  <div class="switch-row">
    <span class="field-label">many</span>
    <GSwitch v-model="many" size="small" />
  </div>
</template>

<script setup lang="ts">
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { boolParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { params, strProxy } = useNodeParams()
const action = strProxy('action', 'parse')
const delimiter = strProxy('delimiter', ',')
const trim = boolParam(params, 'trim')
const hasHeader = boolParam(params, 'hasHeader')
const many = boolParam(params, 'many')
const actionOptions = optionsOf(['parse', 'stringify'])
const delimiterOptions = optionsOf([',', ';', '\\t'])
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

.switch-inline {
  justify-self: start;
}
</style>
