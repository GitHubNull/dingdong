<template>
  <div class="form-field">
    <span class="field-label">ms</span>
    <GInput v-model="ms" placeholder="0..5000" />
    <span class="field-hint">{{ t('pipeline.nodeParams.delay.hint') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const ms = strProxy('ms', '0')
</script>
