<template>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">statusCode</span>
      <GInput v-model="statusCode" placeholder="200" />
    </div>
    <div class="form-field">
      <span class="field-label">bodyMode</span>
      <GSelect v-model="bodyMode" :options="bodyModeOptions" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.headers') }}</span>
    <GTextarea v-model="headers" :rows="3" placeholder="X-Made-By: dingdong" />
  </div>
  <div v-if="bodyMode !== 'keep'" class="form-field">
    <span class="field-label">{{ t('pipeline.params.body') }}</span>
    <GTextarea v-model="body" :rows="4" :placeholder="t('pipeline.nodeParams.httpResponse.bodyHint')" />
  </div>
  <span class="field-hint">{{ t('pipeline.nodeParams.httpResponse.hint') }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const statusCode = strProxy('statusCode')
const headers = strProxy('headers')
const body = strProxy('body')
const bodyMode = strProxy('bodyMode', 'replace')
const bodyModeOptions = optionsOf(['replace', 'keep'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
