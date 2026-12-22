<template>
  <div class="form-field">
    <span class="field-label">action</span>
    <GSelect v-model="action" :options="actionOptions" />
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
const action = strProxy('action', 'toJson')
const many = boolParam(params, 'many')
const actionOptions = optionsOf(['toJson', 'fromYaml', 'validate'])
</script>

<style scoped>
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
