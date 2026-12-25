<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.template') }}</span>
    <GTextarea v-model="template" :rows="5" :placeholder="t('pipeline.nodeParams.textTemplate.hint')" />
  </div>
  <NodeWriteRefField :params="() => params" param-key="output" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const template = strProxy('template')
</script>
