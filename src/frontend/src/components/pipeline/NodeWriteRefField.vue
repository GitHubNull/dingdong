<template>
  <div class="form-field">
    <span class="field-label">{{ labelText }}</span>
    <div class="row">
      <GSelect v-model="mode" :options="modeOptions" class="row__kind" />
      <GInput
        v-if="mode === 'var'"
        v-model="varName"
        :placeholder="t('pipeline.params.saveAs')"
        class="row__grow"
      />
      <GInput
        v-else-if="mode !== 'body'"
        v-model="selector"
        :placeholder="t('pipeline.params.hint.selectorJson')"
        class="row__grow"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { writeRefModeOptions, writeRefModel } from './nodeParamsHelpers'

const props = defineProps<{
  params: () => Record<string, unknown>
  paramKey: string
  label?: string
}>()

const { t } = useI18n()
const { mode, varName, selector } = writeRefModel(computed(props.params), props.paramKey)
const modeOptions = computed(() => writeRefModeOptions(t))
const labelText = computed(() => props.label ?? t('pipeline.params.output'))
</script>

<style scoped>
.row {
  display: flex;
  gap: 6px;
}

.row__kind {
  flex: none;
  width: 130px;
}

.row__grow {
  flex: 1;
  min-width: 0;
}
</style>
