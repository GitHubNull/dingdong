<template>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">size</span>
      <GInput v-model="size" placeholder="1..1000" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.nodeParams.batch.mode') }}</span>
      <GSelect v-model="mode" :options="modeOptions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const size = strProxy('size', '10')
const mode = strProxy('mode', 'group')
const modeOptions = optionsOf(['group', 'collapseToArray'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
