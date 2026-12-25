<template>
  <div class="form-field">
    <span class="field-label">path</span>
    <GInput v-model="path" :placeholder="t('pipeline.nodeParams.file.pathHint')" />
  </div>
  <div class="form-field">
    <span class="field-label">contentSource</span>
    <GSelect v-model="contentSource" :options="contentSourceOptions" />
  </div>
  <div v-if="contentSource === 'var'" class="form-field">
    <span class="field-label">varName</span>
    <GInput v-model="varName" />
  </div>
  <div v-if="contentSource === 'template'" class="form-field">
    <span class="field-label">{{ t('pipeline.params.template') }}</span>
    <GTextarea v-model="template" :rows="3" />
  </div>
  <div class="form-field">
    <span class="field-label">encoding</span>
    <GSelect v-model="encoding" :options="encodingOptions" />
  </div>
  <div class="switch-row">
    <span class="field-label">append</span>
    <GSwitch v-model="append" size="small" />
  </div>
  <div class="switch-row">
    <span class="field-label">createParent</span>
    <GSwitch v-model="createParent" size="small" />
  </div>
  <span class="field-hint field-hint--warn">{{ t('pipeline.nodeParams.file.warn') }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import { boolParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const path = strProxy('path')
const contentSource = strProxy('contentSource', 'body')
const varName = strProxy('varName')
const template = strProxy('template')
const encoding = strProxy('encoding', 'text')
const append = boolParam(params, 'append')
const createParent = boolParam(params, 'createParent')
const contentSourceOptions = optionsOf(['body', 'var', 'template'])
const encodingOptions = optionsOf(['text', 'base64'])
</script>

<style scoped>
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
