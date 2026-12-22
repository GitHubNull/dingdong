<template>
  <div class="form-field">
    <div class="rules-head">
      <span class="field-label">{{ t('pipeline.nodeParams.change.rules') }}</span>
      <GButton variant="toolbar" size="sm" @click="addRule">
        <template #icon><DdPlus size="13" /></template>
        {{ t('pipeline.nodeParams.change.addRule') }}
      </GButton>
    </div>
    <div v-for="(_, index) in rules" :key="index" class="rule-card">
      <div class="rule-card__head">
        <GSelect v-model="opModel(index).value" :options="opOptions" class="rule-card__op" />
        <GButton
          variant="toolbar"
          size="sm"
          :aria-label="t('common.delete')"
          @click="removeRule(index)"
        >
          <template #icon><DdDelete size="13" /></template>
        </GButton>
      </div>
      <NodePropertyField v-if="opModel(index).value === 'move'" :params="() => ruleRef(index).value" param-key="from" />
      <NodeWriteRefField :params="() => ruleRef(index).value" param-key="to" :label="t('pipeline.nodeParams.change.to')" />
      <template v-if="opModel(index).value !== 'delete'">
        <div class="rule-card__value">
          <GInput
            v-model="valueModel(index).value"
            :placeholder="t('pipeline.nodeParams.change.value')"
            class="rule-card__grow"
          />
          <GSelect v-model="valueTypeModel(index).value" :options="valueTypeOptions" class="rule-card__type" />
        </div>
      </template>
    </div>
    <span class="field-hint">{{ t('pipeline.nodeParams.change.rulesHint') }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import NodePropertyField from './NodePropertyField.vue'
import NodeWriteRefField from './NodeWriteRefField.vue'
import { arrayParam, optionsOf } from './nodeParamsHelpers'
import { useNodeParams } from './useNodeParams'

const { t } = useI18n()
const { params } = useNodeParams()
const rules = arrayParam<Record<string, unknown>>(params, 'rules')

const opOptions = optionsOf(['set', 'delete', 'move'])
const valueTypeOptions = optionsOf(['text', 'json'])

function ruleRef(index: number): ComputedRef<Record<string, unknown>> {
  return computed({
    get: () => rules.value[index] ?? {},
    set: (value: Record<string, unknown>) => {
      const next = [...rules.value]
      next[index] = value
      rules.value = next
    }
  })
}

function fieldModel(index: number, key: string, fallback = '') {
  return computed({
    get: () => String(rules.value[index]?.[key] ?? fallback),
    set: (value: string) => {
      const next = [...rules.value]
      next[index] = { ...next[index], [key]: value }
      rules.value = next
    }
  })
}

const opModel = (index: number) => fieldModel(index, 'op', 'set')
const valueModel = (index: number) => fieldModel(index, 'value')
const valueTypeModel = (index: number) => fieldModel(index, 'valueType', 'text')

function addRule(): void {
  rules.value = [...rules.value, { op: 'set', to: { var: '' }, value: '', valueType: 'text' }]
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

.rule-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
  padding: 8px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
}

.rule-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rule-card__op {
  flex: 1;
}

.rule-card__value {
  display: flex;
  gap: 6px;
}

.rule-card__grow {
  flex: 1;
  min-width: 0;
}

.rule-card__type {
  flex: none;
  width: 92px;
}
</style>
