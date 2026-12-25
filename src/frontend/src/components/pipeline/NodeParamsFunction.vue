<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.fn.code') }}</span>
    <GCodeEditor v-model="code" language="go" />
    <span v-if="goMissing" class="field-hint field-hint--warn">{{ t('pipeline.script.goMissing') }}</span>
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.nodeParams.fn.topic') }}</span>
    <GInput v-model="topic" :placeholder="t('pipeline.nodeParams.fn.topicHint')" />
  </div>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.timeoutMs') }}</span>
    <GInput v-model="timeoutMs" placeholder="10000" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { strProxy, goMissing } = useNodeParams()
const code = strProxy('code')
const topic = strProxy('topic')
const timeoutMs = strProxy('timeoutMs', '10000')
</script>
