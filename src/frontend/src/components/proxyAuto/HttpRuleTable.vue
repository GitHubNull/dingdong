<template>
  <div class="rule-table-wrap">
    <div class="rule-toolbar">
      <button class="tool-btn" type="button" @click="emit('add')">
        <RiAddLine size="14" />
        {{ t('proxyAuto.common.add') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('edit')">
        <RiEditLine size="14" />
        {{ t('proxyAuto.common.edit') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('remove')">
        <RiDeleteBinLine size="14" />
        {{ t('proxyAuto.common.remove') }}
      </button>
      <span class="toolbar-divider"></span>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(-1)"
        :title="t('proxyAuto.common.up')"
        :aria-label="t('proxyAuto.common.up')"
        @click="emit('up')"
      >
        <RiArrowUpLine size="14" />
      </button>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(1)"
        :title="t('proxyAuto.common.down')"
        :aria-label="t('proxyAuto.common.down')"
        @click="emit('down')"
      >
        <RiArrowDownLine size="14" />
      </button>
    </div>

    <div class="table-scroll">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="col-enabled">{{ t('proxyAuto.http.table.enabled') }}</th>
            <th class="col-item">{{ t('proxyAuto.http.table.item') }}</th>
            <th class="col-name">{{ t('proxyAuto.http.table.name') }}</th>
            <th class="col-match">{{ t('proxyAuto.http.table.match') }}</th>
            <th class="col-replace">{{ t('proxyAuto.http.table.replace') }}</th>
            <th class="col-type">{{ t('proxyAuto.http.table.type') }}</th>
            <th>{{ t('proxyAuto.http.table.comment') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="rule in rules"
            :key="rule.id"
            :class="['rule-row', { selected: rule.id === selectedId, disabled: !rule.enabled }]"
            @click="emit('select', rule.id)"
            @dblclick="emit('edit')"
          >
            <td class="cell-enabled" @click.stop>
              <GSwitch
                :model-value="rule.enabled"
                size="small"
                @update:model-value="emit('toggle', rule.id, $event)"
              />
            </td>
            <td>{{ t(itemLabel(rule.item)) }}</td>
            <td class="cell-name" :title="rule.name">{{ rule.name || '—' }}</td>
            <td class="cell-code" :title="rule.matchExpression">
              <code v-if="rule.matchExpression">{{ rule.matchExpression }}</code>
              <span v-else class="muted">—</span>
            </td>
            <td class="cell-code" :title="rule.replaceExpression">
              <code v-if="rule.replaceExpression">{{ rule.replaceExpression }}</code>
              <span v-else class="muted">—</span>
            </td>
            <td>{{ t(MATCH_TYPE_LABEL_KEYS[rule.matchType]) }}</td>
            <td class="cell-comment" :title="rule.comment">{{ rule.comment || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="rules.length === 0" class="empty-rules">
        <GEmpty :description="t('proxyAuto.common.empty')">
          <template #actions>
            <GEmptyAction :icon="RiAddLine" :label="t('proxyAuto.common.add')" @click="emit('add')" />
            <GEmptyAction :icon="RiUploadLine" :label="t('proxyAuto.gear.load')" @click="emit('import')" />
          </template>
        </GEmpty>
      </div>
    </div>
    <p class="table-hint">{{ t('proxyAuto.http.sectionHint') }}</p>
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
  RiEditLine,
  RiUploadLine
} from '@remixicon/vue'
import type { ProxyAutoHttpRule, ProxyAutoHttpRuleItem } from '@/services/api'
import { HTTP_RULE_ITEM_OPTIONS, MATCH_TYPE_LABEL_KEYS } from './proxyAutoFormats'

const props = defineProps<{
  rules: ProxyAutoHttpRule[]
  selectedId: string
}>()

const emit = defineEmits<{
  add: []
  edit: []
  remove: []
  select: [id: string]
  toggle: [id: string, enabled: boolean]
  up: []
  down: []
  import: []
}>()

const { t } = useI18n()

const itemLabel = (item: ProxyAutoHttpRuleItem): string =>
  HTTP_RULE_ITEM_OPTIONS.find(option => option.value === item)?.labelKey ??
  'proxyAuto.http.items.requestHeader'

const canMove = (delta: number): boolean => {
  if (!props.selectedId) return false
  const index = props.rules.findIndex(rule => rule.id === props.selectedId)
  return index > -1 && index + delta >= 0 && index + delta < props.rules.length
}
</script>

<style scoped src="./ProxyAutoRuleTable.styles.css"></style>
