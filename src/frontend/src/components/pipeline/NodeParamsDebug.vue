<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.output') }}</span>
    <GSelect v-model="debugOutput" :options="debugOutputOptions" />
    <span class="field-hint">{{ t('pipeline.params.hint.debugOutput') }}</span>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.label') }}</span>
    <GInput v-model="debugLabel" :placeholder="t('pipeline.params.hint.debugLabel')" />
  </div>
  <div class="form-field">
    <div class="switch-row">
      <span class="field-label">{{ t('pipeline.params.listenLive') }}</span>
      <GSwitch v-model="listenLive" size="small" />
    </div>
    <span class="field-hint">{{ t('pipeline.params.hint.listenLive') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { debugOutput, debugOutputOptions, debugLabel, listenLive } = useNodeParams()
</script>
