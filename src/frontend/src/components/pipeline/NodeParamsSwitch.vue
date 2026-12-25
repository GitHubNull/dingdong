<template>
  <NodePropertyField :params="() => params" />
  <div class="form-field">
    <div class="rules-head">
      <span class="field-label">{{ t('pipeline.nodeParams.switch.rules') }}</span>
      <GButton variant="toolbar" size="sm" @click="addRule">
        <template #icon><DdPlus size="13" /></template>
        {{ t('pipeline.nodeParams.switch.addRule') }}
      </GButton>
    </div>
    <div v-for="(_, index) in rules" :key="index" class="rule-item">
      <NodeConditionEditor v-model="rules[index]" />
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="rules.length <= 1"
        :aria-label="t('common.delete')"
        @click="removeRule(index)"
      >
        <template #icon><DdDelete size="13" /></template>
      </GButton>
    </div>
    <span class="field-hint">{{ t('pipeline.nodeParams.switch.rulesHint') }}</span>
  </div>
  <div class="switch-row">
    <span class="field-label">{{ t('pipeline.nodeParams.switch.stopAfterFirst') }}</span>
    <GSwitch v-model="stopAfterFirst" size="small" />
  </div>
  <div class="switch-row">
    <span class="field-label">{{ t('pipeline.nodeParams.switch.otherwise') }}</span>
    <GSwitch v-model="otherwise" size="small" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import NodeConditionEditor from './NodeConditionEditor.vue'
import NodePropertyField from './NodePropertyField.vue'
import { arrayParam, boolParam } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params } = useNodeParams()
const rules = arrayParam<Record<string, unknown>>(params, 'rules')
const stopAfterFirst = boolParam(params, 'stopAfterFirst')
const otherwise = boolParam(params, 'otherwise')

function addRule(): void {
  rules.value = [...rules.value, { op: 'always', value: '', value2: '' }]
}

function removeRule(index: number): void {
  rules.value = rules.value.filter((_, i) => i !== index)
}
</script>

<style scoped>
.rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rule-item {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
