<template>
  <div class="rule-table-wrap">
    <div class="rule-toolbar">
      <button class="tool-btn" type="button" @click="emit('add')">
        <DdPlus size="14" />
        {{ t('proxy.intercept.rules.toolbar.add') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('edit', selectedId)">
        <DdEdit size="14" />
        {{ t('proxy.intercept.rules.toolbar.edit') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('remove')">
        <DdDelete size="14" />
        {{ t('proxy.intercept.rules.toolbar.remove') }}
      </button>
      <span class="toolbar-divider"></span>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(-1)"
        :title="t('proxy.intercept.rules.toolbar.up')"
        :aria-label="t('proxy.intercept.rules.toolbar.up')"
        @click="emit('up')"
      >
        <DdArrowUp size="14" />
      </button>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(1)"
        :title="t('proxy.intercept.rules.toolbar.down')"
        :aria-label="t('proxy.intercept.rules.toolbar.down')"
        @click="emit('down')"
      >
        <DdArrowDown size="14" />
      </button>
    </div>

    <div class="table-scroll">
      <GDataTable
        class="rule-datatable"
        :value="section.rules"
        data-key="id"
        :row-class="rowClass"
        @row-click="onRowClick"
        @row-dblclick="onRowDblClick"
      >
        <template #empty>
          <div class="empty-rules">
            <GEmpty :description="t('proxy.intercept.rules.empty')">
              <template #actions>
                <GEmptyAction
                  :icon="DdPlus"
                  :label="t('proxy.intercept.rules.toolbar.add')"
                  @click="emit('add')"
                />
              </template>
            </GEmpty>
          </div>
        </template>
        <GColumn
          field="enabled"
          :header="t('proxy.intercept.rules.table.enabled')"
          :style="{ width: '64px' }"
          body-class="cell-enabled"
        >
          <template #body="{ data }">
            <span class="cell-enabled-wrap" @click.stop>
              <GSwitch
                :model-value="data.enabled"
                size="small"
                @update:model-value="emit('toggle', data.id, $event)"
              />
            </span>
          </template>
        </GColumn>
        <GColumn
          field="operator"
          :header="t('proxy.intercept.rules.table.operator')"
          :style="{ width: '72px' }"
          body-class="cell-operator"
        >
          <template #body="{ data }">
            <span v-if="data.id === firstEnabledId" class="muted">—</span>
            <span v-else>{{ operatorLabel(data.operator) }}</span>
          </template>
        </GColumn>
        <GColumn
          field="matchType"
          :header="t('proxy.intercept.rules.table.matchType')"
          :style="{ width: '150px' }"
        >
          <template #body="{ data }">{{ matchTypeLabel(data.matchType) }}</template>
        </GColumn>
        <GColumn
          field="relationship"
          :header="t('proxy.intercept.rules.table.relationship')"
          :style="{ width: '150px' }"
        >
          <template #body="{ data }">{{ relationshipLabel(data) }}</template>
        </GColumn>
        <GColumn field="condition" :header="t('proxy.intercept.rules.table.condition')" body-class="cell-condition">
          <template #body="{ data }">
            <code v-if="data.condition" :title="data.condition">{{ data.condition }}</code>
            <span v-else class="muted">—</span>
          </template>
        </GColumn>
      </GDataTable>
    </div>
    <p class="table-hint">{{ t('proxy.intercept.rules.table.hint') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GColumn from 'dingdong-ui/components/display/GColumn.vue'
import GDataTable from 'dingdong-ui/components/display/GDataTable.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { DdArrowDown, DdArrowUp, DdDelete, DdEdit, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import type {
  BooleanOperator,
  InterceptHttpRule,
  InterceptRuleSection,
  MatchType
} from '@/services/api'
import {
  matchTypeOptions,
  relationshipOptions,
  type RulePhase
} from './interceptRuleFormats'

const props = defineProps<{
  section: InterceptRuleSection
  phase: RulePhase
  selectedId: string
  firstEnabledId: string
}>()

const emit = defineEmits<{
  add: []
  edit: [id: string]
  remove: []
  select: [id: string]
  toggle: [id: string, enabled: boolean]
  up: []
  down: []
}>()

const { t } = useI18n()

function rowClass(rule: InterceptHttpRule): string {
  return [
    'rule-row',
    rule.id === props.selectedId ? 'selected' : '',
    rule.enabled ? '' : 'disabled'
  ]
    .filter(Boolean)
    .join(' ')
}

function onRowClick(event: { data: InterceptHttpRule }): void {
  emit('select', event.data.id)
}

function onRowDblClick(event: { data: InterceptHttpRule }): void {
  emit('edit', event.data.id)
}

const operatorLabel = (operator: BooleanOperator): string =>
  t(operator === 'and' ? 'proxy.intercept.rules.operations.and' : 'proxy.intercept.rules.operations.or')

const matchTypeLabel = (type: MatchType): string => {
  const option = matchTypeOptions(props.phase).find(item => item.value === type)
  return option ? t(option.labelKey) : type
}

const relationshipLabel = (rule: InterceptHttpRule): string => {
  const option = relationshipOptions(rule.matchType).find(item => item.value === rule.relationship)
  return option ? t(option.labelKey) : rule.relationship
}

const canMove = (delta: number): boolean => {
  if (!props.selectedId) return false
  const index = props.section.rules.findIndex(rule => rule.id === props.selectedId)
  return index > -1 && index + delta >= 0 && index + delta < props.section.rules.length
}
</script>

<style scoped src="./InterceptRuleTable.styles.css"></style>
