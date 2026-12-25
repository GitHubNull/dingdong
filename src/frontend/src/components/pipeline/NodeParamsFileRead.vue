<template>
  <div class="form-field">
    <span class="field-label">path</span>
    <GInput v-model="path" :placeholder="t('pipeline.nodeParams.file.pathHint')" />
  </div>
  <div class="form-field">
    <span class="field-label">encoding</span>
    <GSelect v-model="encoding" :options="encodingOptions" />
  </div>
  <NodeWriteRefField :params="() => params" param-key="output" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params, strProxy } = useNodeParams()
const path = strProxy('path')
const encoding = strProxy('encoding', 'text')
const encodingOptions = optionsOf(['text', 'base64'])
</script>
