<template>
  <NodePropertyField :params="() => params" param-key="property" />
  <div class="grid">
    <div class="form-field">
      <span class="field-label">order</span>
      <GSelect v-model="order" :options="orderOptions" />
    </div>
    <div class="form-field">
      <span class="field-label">as</span>
      <GSelect v-model="as" :options="asOptions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodePropertyField from './NodePropertyField.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { params, strProxy } = useNodeParams()
const order = strProxy('order', 'asc')
const as = strProxy('as', 'auto')
const orderOptions = optionsOf(['asc', 'desc'])
const asOptions = optionsOf(['auto', 'string', 'number'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
