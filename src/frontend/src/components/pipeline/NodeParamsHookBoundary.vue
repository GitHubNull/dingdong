<template>
  <div class="form-field">
    <span class="field-hint">{{ t(`pipeline.node.boundary.${kind}`) }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { node } = useNodeParams()
const kind = computed(() => node.value?.kind ?? 'hookIn')
</script>
