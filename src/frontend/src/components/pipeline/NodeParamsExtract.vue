<template>
  <template v-if="node?.kind === 'extract'">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.source') }}</span>
      <GSelect v-model="extractSource" :options="sourceOptions" />
    </div>
    <div v-if="extractSource !== 'body'" class="form-field">
      <span class="field-label">{{ t('pipeline.params.selector') }}</span>
      <GInput v-model="extractSelector" :placeholder="t('pipeline.params.hint.selectorJson')" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.saveAs') }}</span>
      <GInput v-model="saveAsValue" :placeholder="t('pipeline.params.hint.saveAs')" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.regex') }}</span>
      <GInput v-model="regexValue" placeholder="key=([a-z0-9]+)" />
    </div>
  </template>

  <template v-else-if="node?.kind === 'template'">
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.saveAs') }}</span>
      <GInput v-model="saveAsValue" :placeholder="t('pipeline.params.hint.saveAs')" />
    </div>
    <div class="form-field">
      <span class="field-label">{{ t('pipeline.params.template') }}</span>
      <GInput v-model="templateValue" placeholder="prefix-{{other}}" />
    </div>
  </template>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const {
  node,
  extractSource,
  extractSelector,
  saveAsValue,
  regexValue,
  templateValue,
  sourceOptions
} = useNodeParams()
</script>
