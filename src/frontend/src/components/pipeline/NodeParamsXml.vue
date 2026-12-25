<template>
  <div class="form-field">
    <span class="field-label">action</span>
    <GSelect v-model="action" :options="actionOptions" />
  </div>
  <span class="field-hint">{{ t('pipeline.nodeParams.xml.hint') }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy } = useNodeParams()
const action = strProxy('action', 'toJson')
const actionOptions = optionsOf(['toJson', 'fromJson', 'validate'])
</script>
