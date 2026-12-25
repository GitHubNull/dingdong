<template>
  <div class="form-field">
    <span class="field-label">selector</span>
    <GInput v-model="selector" placeholder="li.item" />
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">extract</span>
      <GSelect v-model="extract" :options="extractOptions" />
    </div>
    <div v-if="extract === 'attr'" class="form-field">
      <span class="field-label">attr</span>
      <GInput v-model="attr" placeholder="href" />
    </div>
  </div>
  <div class="switch-row">
    <span class="field-label">all</span>
    <GSwitch v-model="all" size="small" />
  </div>
  <div class="switch-row">
    <span class="field-label">trim</span>
    <GSwitch v-model="trim" size="small" />
  </div>
  <NodeWriteRefField :params="() => params" param-key="output" />
</template>

<script setup lang="ts">
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { boolParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { params, strProxy } = useNodeParams()
const selector = strProxy('selector')
const extract = strProxy('extract', 'text')
const attr = strProxy('attr')
const all = boolParam(params, 'all')
const trim = boolParam(params, 'trim')
const extractOptions = optionsOf(['text', 'html', 'attr'])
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
