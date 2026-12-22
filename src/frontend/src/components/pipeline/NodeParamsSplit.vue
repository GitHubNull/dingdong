<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.split.mode') }}</span>
    <GSelect v-model="mode" :options="modeOptions" />
  </div>
  <div v-if="mode === 'delimiter'" class="form-field">
    <span class="field-label">delimiter</span>
    <GInput v-model="delimiter" placeholder="," />
  </div>
  <div v-if="mode === 'chunks'" class="form-field">
    <span class="field-label">chunkSize</span>
    <GInput v-model="chunkSize" placeholder="1024" />
  </div>
  <div class="form-field">
    <span class="field-label">maxItems</span>
    <GInput v-model="maxItems" placeholder="200" />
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
const mode = strProxy('mode', 'array')
const delimiter = strProxy('delimiter')
const chunkSize = strProxy('chunkSize', '1024')
const maxItems = strProxy('maxItems', '200')
const modeOptions = optionsOf(['array', 'ndjson', 'lines', 'delimiter', 'chunks'])
</script>
