<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.hash') }}</span>
    <GSelect v-model="hashValue" :options="hashOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.outputEncoding') }}</span>
    <GSelect v-model="hashOutput" :options="hashOutputOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.saveAs') }}</span>
    <GInput v-model="saveAsValue" :placeholder="t('pipeline.params.hint.saveAs')" />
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
  hashValue,
  hashOptions,
  hashOutput,
  hashOutputOptions,
  saveAsValue,
  targetLocation,
  targetLocationOptions,
  targetSelector
} = useNodeParams()
</script>
