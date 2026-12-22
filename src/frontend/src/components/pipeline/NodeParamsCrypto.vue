<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.algorithm') }}</span>
    <GSelect v-model="algorithmValue" :options="cipherOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.key') }}</span>
    <GInput v-model="keyValue" :placeholder="t('pipeline.params.hint.key')" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.keyEncoding') }}</span>
    <GSelect v-model="keyEncoding" :options="keyEncodingOptions" />
  </div>
  <template v-if="needsIv">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.iv') }}</span>
      <GInput v-model="ivValue" :placeholder="t('pipeline.params.hint.iv')" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.ivEncoding') }}</span>
      <GSelect v-model="ivEncoding" :options="keyEncodingOptions" />
    </div>
  </template>
  <div v-if="isSm2" class="form-field">
    <span class="field-label">{{ t('pipeline.params.cipherOrder') }}</span>
    <GSelect v-model="cipherOrder" :options="cipherOrderOptions" />
    <span class="field-hint">{{ t('pipeline.params.hint.sm2') }}</span>
  </div>
  <span v-if="isRsa" class="field-hint">{{ t('pipeline.params.hint.rsa') }}</span>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.inputEncoding') }}</span>
    <GSelect v-model="inputEncoding" :options="dataEncodingOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.outputEncoding') }}</span>
    <GSelect v-model="outputEncoding" :options="dataEncodingOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.target') }}</span>
    <GSelect v-model="targetLocation" :options="targetLocationOptions" />
  </div>
  <div v-if="targetLocation !== 'body'" class="form-field">
    <span class="field-label">{{ t('pipeline.params.targetSelector') }}</span>
    <GInput v-model="targetSelector" :placeholder="t('pipeline.params.hint.selectorJson')" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const {
  algorithmValue,
  cipherOptions,
  keyValue,
  keyEncoding,
  keyEncodingOptions,
  needsIv,
  ivValue,
  ivEncoding,
  isSm2,
  isRsa,
  cipherOrder,
  cipherOrderOptions,
  inputEncoding,
  outputEncoding,
  dataEncodingOptions,
  targetLocation,
  targetLocationOptions,
  targetSelector
} = useNodeParams()
</script>
