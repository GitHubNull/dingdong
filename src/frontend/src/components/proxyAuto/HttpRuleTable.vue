<template>
  <div class="rule-table-wrap">
    <div class="rule-toolbar">
      <button class="tool-btn" type="button" @click="emit('add')">
        <DdPlus size="14" />
        {{ t('proxyAuto.common.add') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('edit')">
        <DdEdit size="14" />
        {{ t('proxyAuto.common.edit') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="emit('remove')">
        <DdDelete size="14" />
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
        <DdArrowUp size="14" />
      </button>
      <button
        class="tool-btn icon-only"
        type="button"
        :disabled="!canMove(1)"
        :title="t('proxyAuto.common.down')"
        :aria-label="t('proxyAuto.common.down')"
        @click="emit('down')"
      >
        <DdArrowDown size="14" />
      </button>
    </div>

    <div class="table-scroll">
      <GDataTable
        class="rule-datatable"
        :value="rules"
        data-key="id"
        :row-class="rowClass"
        @row-click="onRowClick"
        @row-dblclick="emit('edit')"
      >
        <template #empty>
          <div class="empty-rules">
            <GEmpty :description="t('proxyAuto.common.empty')">
              <template #actions>
                <GEmptyAction :icon="DdPlus" :label="t('proxyAuto.common.add')" @click="emit('add')" />
                <GEmptyAction :icon="DdUpload" :label="t('proxyAuto.gear.load')" @click="emit('import')" />
              </template>
            </GEmpty>
          </div>
        </template>
        <GColumn
          field="enabled"
          :header="t('proxyAuto.http.table.enabled')"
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
          field="item"
          :header="t('proxyAuto.http.table.item')"
          :style="{ width: '120px' }"
        >
          <template #body="{ data }">{{ t(itemLabel(data.item)) }}</template>
        </GColumn>
        <GColumn
          field="name"
          :header="t('proxyAuto.http.table.name')"
          :style="{ width: '160px' }"
          body-class="cell-name"
        >
          <template #body="{ data }">
            <span :title="data.name">{{ data.name || '—' }}</span>
          </template>
        </GColumn>
        <GColumn
          field="matchExpression"
          :header="t('proxyAuto.http.table.match')"
          :style="{ width: '180px' }"
          body-class="cell-code"
        >
          <template #body="{ data }">
            <code v-if="data.matchExpression" :title="data.matchExpression">{{ data.matchExpression }}</code>
            <span v-else class="muted">—</span>
          </template>
        </GColumn>
        <GColumn
          field="replaceExpression"
          :header="t('proxyAuto.http.table.replace')"
          :style="{ width: '180px' }"
          body-class="cell-code"
        >
          <template #body="{ data }">
            <code v-if="data.replaceExpression" :title="data.replaceExpression">{{ data.replaceExpression }}</code>
            <span v-else class="muted">—</span>
          </template>
        </GColumn>
        <GColumn
          field="matchType"
          :header="t('proxyAuto.http.table.type')"
          :style="{ width: '64px' }"
        >
          <template #body="{ data }">{{ t(matchTypeLabel(data.matchType)) }}</template>
        </GColumn>
        <GColumn field="comment" :header="t('proxyAuto.http.table.comment')" body-class="cell-comment">
          <template #body="{ data }">
            <span :title="data.comment">{{ data.comment || '—' }}</span>
          </template>
        </GColumn>
      </GDataTable>
    </div>
    <p class="table-hint">{{ t('proxyAuto.http.sectionHint') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GColumn from 'dingdong-ui/components/display/GColumn.vue'
import GDataTable from 'dingdong-ui/components/display/GDataTable.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { DdArrowDown, DdArrowUp, DdDelete, DdEdit, DdPlus, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import type { ProxyAutoHttpRule, ProxyAutoHttpRuleItem, ProxyAutoMatchType } from '@/services/api'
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

const matchTypeLabel = (type: ProxyAutoMatchType): string =>
  MATCH_TYPE_LABEL_KEYS[type] ?? MATCH_TYPE_LABEL_KEYS.literal

function rowClass(rule: ProxyAutoHttpRule): string {
  return ['rule-row', rule.id === props.selectedId ? 'selected' : '', rule.enabled ? '' : 'disabled']
    .filter(Boolean)
    .join(' ')
}

function onRowClick(event: { data: ProxyAutoHttpRule }): void {
  emit('select', event.data.id)
}

const canMove = (delta: number): boolean => {
  if (!props.selectedId) return false
  const index = props.rules.findIndex(rule => rule.id === props.selectedId)
  return index > -1 && index + delta >= 0 && index + delta < props.rules.length
}
</script>

<style scoped src="./ProxyAutoRuleTable.styles.css"></style>
