<template>
  <div class="form-field">
    <span class="field-label">program</span>
    <GInput v-model="program" placeholder="/usr/bin/echo" />
  </div>
  <div class="form-field">
    <span class="field-label">args</span>
    <GTextarea v-model="args" :rows="3" :placeholder="t('pipeline.nodeParams.exec.argsHint')" />
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">stdin</span>
      <GSelect v-model="stdin" :options="stdinOptions" />
    </div>
    <div class="form-field">
      <span class="field-label">stdoutTo</span>
      <GSelect v-model="stdoutTo" :options="stdoutOptions" />
    </div>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.timeoutMs') }}</span>
    <GInput v-model="timeoutMs" placeholder="10000" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.saveAs') }}</span>
    <GInput v-model="saveAs" placeholder="stdout" />
  </div>
  <div class="grid">
    <div class="form-field">
      <span class="field-label">saveExitCodeAs</span>
      <GInput v-model="saveExitCodeAs" />
    </div>
    <div class="form-field">
      <span class="field-label">saveStderrAs</span>
      <GInput v-model="saveStderrAs" />
    </div>
  </div>
  <span class="field-hint field-hint--warn">{{ t('pipeline.nodeParams.exec.warn') }}</span>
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
const program = strProxy('program')
const args = strProxy('args')
const stdin = strProxy('stdin', 'none')
const stdoutTo = strProxy('stdoutTo', 'none')
const timeoutMs = strProxy('timeoutMs', '10000')
const saveAs = strProxy('saveAs')
const saveExitCodeAs = strProxy('saveExitCodeAs')
const saveStderrAs = strProxy('saveStderrAs')
const stdinOptions = optionsOf(['none', 'body'])
const stdoutOptions = optionsOf(['none', 'var', 'body'])
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
