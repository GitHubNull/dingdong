<template>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.direction') }}</span>
      <GSelect v-model="direction" :options="directionOptions" />
    </div>
    <div class="form-field">
      <span class="field-label">statusMatch</span>
      <GInput v-model="statusMatch" placeholder="200 / 2xx / 200-299" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">methods</span>
    <GInput v-model="methods" placeholder="GET,POST" />
  </div>
  <div class="form-field">
    <span class="field-label">urlMatch</span>
    <div class="row">
      <GSelect v-model="urlMatch" :options="urlMatchOptions" class="row__kind" />
      <GInput v-if="urlMatch !== 'any'" v-model="urlPattern" class="row__grow" placeholder="/api/" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const direction = strProxy('direction')
const methods = strProxy('methods')
const urlMatch = strProxy('urlMatch', 'any')
const urlPattern = strProxy('urlPattern')
const statusMatch = strProxy('statusMatch')
const directionOptions = computed(() =>
  ['', 'request', 'response'].map((value) => ({
    value,
    label: value ? t(`pipeline.direction.${value}`) : t('pipeline.params.directions.auto')
  }))
)
const urlMatchOptions = optionsOf(['any', 'contains', 'prefix', 'regex'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.row {
  display: flex;
  gap: 6px;
}

.row__kind {
  flex: none;
  width: 118px;
}

.row__grow {
  flex: 1;
  min-width: 0;
}
</style>
