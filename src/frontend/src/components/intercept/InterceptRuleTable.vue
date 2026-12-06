<template>
  <div class="rule-table-wrap">
    <div class="rule-toolbar">
      <button class="tool-btn" type="button" @click="emit('add')">
        <RiAddLine size="14" />
        {{ t('proxy.intercept.rules.toolbar.add') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('edit', selectedId)">
        <RiEditLine size="14" />
        {{ t('proxy.intercept.rules.toolbar.edit') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('remove')">
        <RiDeleteBinLine size="14" />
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
        <RiArrowUpLine size="14" />
      </button>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(1)"
        :title="t('proxy.intercept.rules.toolbar.down')"
        :aria-label="t('proxy.intercept.rules.toolbar.down')"
        @click="emit('down')"
      >
        <RiArrowDownLine size="14" />
      </button>
    </div>

    <div class="table-scroll">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="col-enabled">{{ t('proxy.intercept.rules.table.enabled') }}</th>
            <th class="col-operator">{{ t('proxy.intercept.rules.table.operator') }}</th>
            <th class="col-match">{{ t('proxy.intercept.rules.table.matchType') }}</th>
            <th class="col-relation">{{ t('proxy.intercept.rules.table.relationship') }}</th>
            <th>{{ t('proxy.intercept.rules.table.condition') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="rule in section.rules"
            :key="rule.id"
            :class="['rule-row', { selected: rule.id === selectedId, disabled: !rule.enabled }]"
            @click="emit('select', rule.id)"
            @dblclick="emit('edit', rule.id)"
          >
            <td class="cell-enabled" @click.stop>
              <GSwitch
                :model-value="rule.enabled"
                size="small"
                @update:model-value="emit('toggle', rule.id, $event)"
              />
            </td>
            <td class="cell-operator">
              <span v-if="rule.id === firstEnabledId" class="muted">—</span>
              <span v-else>{{ operatorLabel(rule.operator) }}</span>
            </td>
            <td>{{ matchTypeLabel(rule.matchType) }}</td>
            <td>{{ relationshipLabel(rule) }}</td>
            <td class="cell-condition" :title="rule.condition">
              <code v-if="rule.condition">{{ rule.condition }}</code>
              <span v-else class="muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="section.rules.length === 0" class="empty-rules">
        <GEmpty :description="t('proxy.intercept.rules.empty')">
          <template #actions>
            <GEmptyAction
              :icon="RiAddLine"
              :label="t('proxy.intercept.rules.toolbar.add')"
              @click="emit('add')"
            />
          </template>
        </GEmpty>
      </div>
    </div>
    <p class="table-hint">{{ t('proxy.intercept.rules.table.hint') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowUpLine,
  RiDeleteBinLine,
  RiEditLine
} from '@remixicon/vue'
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
