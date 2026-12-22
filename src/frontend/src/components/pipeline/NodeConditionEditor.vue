<template>
  <div class="condition-row">
    <GSelect v-model="op" :options="opOptions" class="condition-row__op" />
    <template v-if="needsValue">
      <GInput v-model="value" placeholder="value" class="condition-row__value" />
      <GInput v-if="op === 'between'" v-model="value2" placeholder="value2" class="condition-row__value" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { conditionOpOptions } from './nodeParamsHelpers'

/** 条件行编辑器：{op, value, value2} 三键对象的双向绑定。 */
const model = defineModel<Record<string, unknown>>({ required: true })

const op = computed({
  get: () => String(model.value.op ?? 'always'),
  set: (value: string) => {
    model.value = { ...model.value, op: value }
  }
})
const value = computed({
  get: () => String(model.value.value ?? ''),
  set: (value: string) => {
    model.value = { ...model.value, value }
  }
})
const value2 = computed({
  get: () => String(model.value.value2 ?? ''),
  set: (value: string) => {
    model.value = { ...model.value, value2: value }
  }
})
const opOptions = conditionOpOptions()
const needsValue = computed(() => !['empty', 'notEmpty', 'always'].includes(op.value))
</script>

<style scoped>
.condition-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.condition-row__op {
  flex: none;
  width: 118px;
}

.condition-row__value {
  flex: 1;
  min-width: 0;
}
</style>
