<template>
  <div class="form-field">
    <span class="field-label">{{ t('pipeline.params.property') }}</span>
    <div class="row">
      <GSelect v-model="source" :options="sourceOptions" class="row__kind" />
      <GInput
        v-if="source !== 'body'"
        v-model="selector"
        :placeholder="selectorPlaceholder"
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
import { propertyModel, propertySourceOptions } from './nodeParamsHelpers'

const props = defineProps<{
  params: () => Record<string, unknown>
  paramKey?: string
}>()

const { t } = useI18n()
const { source, selector } = propertyModel(computed(props.params), props.paramKey ?? 'property')
const sourceOptions = computed(() => propertySourceOptions(t))
const selectorPlaceholder = computed(() => t('pipeline.params.hint.selectorJson'))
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
