<template>
  <GAlert v-if="goMissing" type="warning" :title="t('pipeline.script.goMissing')" />
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.script') }}</span>
    <GSelect v-model="scriptIdValue" :options="scriptOptions" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.timeoutMs') }}</span>
    <GInput v-model="timeoutMsValue" placeholder="10000" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GAlert from 'dingdong-ui/components/feedback/GAlert.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { goMissing, scriptIdValue, scriptOptions, timeoutMsValue } = useNodeParams()
</script>
