<template>
  <div class="form-field">
    <span class="field-label">count</span>
    <GInput v-model="count" placeholder="1..100" />
  </div>
  <div class="form-field">
    <span class="field-label">intervalMs</span>
    <GInput v-model="intervalMs" placeholder="0" />
  </div>
  <div class="form-field">
    <span class="field-label">initialDelayMs</span>
    <GInput v-model="initialDelayMs" placeholder="0" />
  </div>
  <span class="field-hint">{{ t('pipeline.nodeParams.trigger.hint') }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const count = strProxy('count', '2')
const intervalMs = strProxy('intervalMs', '0')
const initialDelayMs = strProxy('initialDelayMs', '0')
</script>
