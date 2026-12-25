<template>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">method</span>
      <GInput v-model="method" placeholder="GET" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.timeoutMs') }}</span>
      <GInput v-model="timeoutMs" placeholder="10000" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">url</span>
    <GInput v-model="url" :placeholder="t('pipeline.nodeParams.httpRequest.urlHint')" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.headers') }}</span>
    <GTextarea v-model="headers" :rows="2" placeholder="Authorization: Bearer {{token}}" />
  </div>
  <div class="form-field">
    <span class="field-label">bodySource</span>
    <GSelect v-model="bodySource" :options="bodySourceOptions" />
  </div>
  <div v-if="bodySource === 'template'" class="form-field">
    <span class="field-label">bodyTemplate</span>
    <GTextarea v-model="bodyTemplate" :rows="3" />
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.saveAs') }}</span>
      <GInput v-model="saveAs" />
    </div>
    <div class="form-field">
      <span class="field-label">extractPointer</span>
      <GInput v-model="extractPointer" placeholder="data.token" />
    </div>
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">statusSaveAs</span>
      <GInput v-model="statusSaveAs" />
    </div>
    <div class="form-field">
      <span class="field-label">writeBack</span>
      <GSelect v-model="writeBack" :options="writeBackOptions" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">maxResponseBytes</span>
    <GInput v-model="maxResponseBytes" placeholder="4194304" />
  </div>
  <span class="field-hint field-hint--warn">{{ t('pipeline.nodeParams.httpRequest.warn') }}</span>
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
const method = strProxy('method')
const url = strProxy('url')
const headers = strProxy('headers')
const bodySource = strProxy('bodySource', 'none')
const bodyTemplate = strProxy('bodyTemplate')
const timeoutMs = strProxy('timeoutMs', '10000')
const maxResponseBytes = strProxy('maxResponseBytes', '4194304')
const saveAs = strProxy('saveAs')
const extractPointer = strProxy('extractPointer')
const statusSaveAs = strProxy('statusSaveAs')
const writeBack = strProxy('writeBack', 'none')
const bodySourceOptions = optionsOf(['none', 'template', 'message'])
const writeBackOptions = optionsOf(['none', 'body'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
