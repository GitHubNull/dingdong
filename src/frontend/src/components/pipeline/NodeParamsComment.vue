<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.text') }}</span>
    <GTextarea
      v-model="commentText"
      :rows="9"
      :placeholder="t('pipeline.params.hint.commentText')"
    />
    <span class="field-hint">{{ t('pipeline.params.hint.commentNote') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { commentText } = useNodeParams()
</script>
