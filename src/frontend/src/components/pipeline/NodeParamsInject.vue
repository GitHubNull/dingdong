<template>
  <GAlert type="info" :title="t('pipeline.params.hint.inject')" />
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.injectDirection') }}</span>
    <GSelect v-model="injectDirection" :options="injectDirectionOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.method') }}</span>
    <GInput v-model="injectMethod" placeholder="GET" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.url') }}</span>
    <GInput v-model="injectUrl" placeholder="http://example.test/" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.statusCode') }}</span>
    <GInput v-model="injectStatusCode" placeholder="200" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.headers') }}</span>
    <GTextarea v-model="injectHeaders" :rows="3" placeholder="Content-Type: application/json" />
    <span class="field-hint">{{ t('pipeline.params.hint.injectHeaders') }}</span>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.body') }}</span>
    <GTextarea v-model="injectBody" :rows="4" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.vars') }}</span>
    <GTextarea v-model="injectVars" :rows="3" placeholder="token=abc123" />
    <span class="field-hint">{{ t('pipeline.params.hint.injectVars') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GAlert from 'dingdong-ui/components/feedback/GAlert.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const {
  injectMethod,
  injectUrl,
  injectStatusCode,
  injectHeaders,
  injectBody,
  injectVars,
  injectDirection,
  injectDirectionOptions
} = useNodeParams()
</script>
