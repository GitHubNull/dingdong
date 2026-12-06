<template>
  <section class="rule-section" :class="{ 'rule-section--fill': fill }">
    <div class="rule-toolbar">
      <h3 class="rule-title">{{ title }} <span>{{ rules.length }}</span></h3>
      <div class="rule-actions">
        <button type="button" class="rule-btn" :disabled="busy" @click="emit('add')">
          <RiAddLine size="14" />{{ t('common.add') }}
        </button>
        <button type="button" class="rule-btn" :disabled="busy || !selectedId" @click="emit('edit')">
          <RiEditLine size="14" />{{ t('common.edit') }}
        </button>
        <button type="button" class="rule-btn" :disabled="busy || !selectedId" @click="emit('remove')">
          <RiDeleteBinLine size="14" />{{ t('common.remove') }}
        </button>
        <button v-if="pasteable" type="button" class="rule-btn" :disabled="busy" @click="emit('paste')">
          <RiClipboardLine size="14" />{{ t('target.ruleTable.pasteUrl') }}
        </button>
      </div>
      <div class="rule-io">
        <button type="button" class="rule-btn" :disabled="busy" @click="emit('export')">
          <RiDownloadLine size="14" />{{ t('target.ruleTable.export') }}
        </button>
        <button type="button" class="rule-btn" :disabled="busy" @click="emit('import')">
          <RiUploadLine size="14" />{{ t('target.ruleTable.import') }}
        </button>
      </div>
    </div>

    <div class="rule-table-wrap">
      <table class="rule-table" :class="{ 'is-empty': !rules.length }">
        <thead>
          <tr>
            <th class="w-20">{{ t('target.ruleTable.colEnabled') }}</th>
            <th>{{ t('target.ruleTable.colPrefix') }}</th>
            <th class="w-36">{{ t('target.ruleTable.colIncludeSubdomains') }}</th>
            <th v-if="advanced">{{ t('target.ruleTable.colProtocol') }}</th>
            <th v-if="advanced">{{ t('target.ruleTable.colHost') }}</th>
            <th v-if="advanced">{{ t('target.ruleTable.colPort') }}</th>
            <th v-if="advanced">{{ t('target.ruleTable.colFile') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="rule in rules"
            :key="rule.id"
            :class="{ selected: selectedId === rule.id }"
            :aria-selected="selectedId === rule.id"
            @click="emit('select', rule.id)"
            @dblclick="emit('edit', rule.id)"
          >
            <td>
              <input
                type="checkbox"
                :checked="rule.enabled"
                :disabled="busy"
                :aria-label="t('target.ruleTable.enabledState', { title })"
                @click.stop
                @change="onToggle(rule, $event)"
              />
            </td>
            <td class="rule-cell" :title="rule.prefix">{{ rule.prefix || '—' }}</td>
            <td>{{ rule.includeSubdomains ? t('common.yes') : t('common.no') }}</td>
            <td v-if="advanced" class="rule-cell" :title="rule.protocol">{{ rule.protocol || '—' }}</td>
            <td v-if="advanced" class="rule-cell" :title="rule.hostOrIpRange">{{ rule.hostOrIpRange || '—' }}</td>
            <td v-if="advanced" class="rule-cell" :title="rule.port">{{ rule.port || '—' }}</td>
            <td v-if="advanced" class="rule-cell" :title="rule.file">{{ rule.file || '—' }}</td>
          </tr>
          <tr v-if="!rules.length">
            <td :colspan="advanced ? 7 : 3" class="rule-empty">
              <GEmpty size="small" :description="t('target.ruleTable.empty')">
                <template #actions>
                  <GEmptyAction
                    :icon="RiAddLine"
                    :label="t('target.ruleTable.add')"
                    @click="emit('add')"
                  />
                  <GEmptyAction
                    v-if="pasteable"
                    :icon="RiUploadLine"
                    :label="t('target.ruleTable.import')"
                    @click="emit('import')"
                  />
                </template>
              </GEmpty>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiClipboardLine,
  RiDeleteBinLine,
  RiDownloadLine,
  RiEditLine,
  RiUploadLine
} from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'

const { t } = useI18n()
import type { ScopeRule } from '@/services/api'

interface Props {
  title: string
  rules: ScopeRule[]
  advanced: boolean
  selectedId: string | null
  busy: boolean
  pasteable?: boolean
  /** 占满父容器剩余高度（空态也填满），用于最后一个分区 */
  fill?: boolean
}

withDefaults(defineProps<Props>(), { pasteable: false, fill: false })

const emit = defineEmits<{
  add: []
  edit: [id?: string]
  remove: []
  select: [id: string]
  toggle: [payload: { rule: ScopeRule; enabled: boolean }]
  paste: []
  export: []
  import: []
}>()

function onToggle(rule: ScopeRule, event: Event) {
  emit('toggle', { rule, enabled: (event.target as HTMLInputElement).checked })
}
</script>

<style scoped>
.rule-section {
  @apply overflow-hidden rounded border border-gray-200 bg-white;
}

.rule-toolbar {
  @apply flex min-h-11 flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2;
}

.rule-title {
  @apply m-0 text-sm font-semibold text-gray-800;
}

.rule-title span {
  @apply ml-1 text-xs font-normal text-gray-500;
}

.rule-actions {
  @apply flex flex-wrap items-center gap-1;
}

.rule-io {
  @apply ml-auto flex flex-wrap items-center gap-1;
}

.rule-btn {
  @apply inline-flex h-7 items-center gap-1 rounded border border-gray-300 bg-white px-2 text-xs text-gray-700
    hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40;
}

.rule-table-wrap {
  @apply max-h-64 overflow-auto;
}

.rule-table {
  @apply w-full border-collapse text-left text-xs;
  min-width: 640px;
}

.rule-table th {
  @apply sticky top-0 z-10 whitespace-nowrap border-b border-gray-200 bg-gray-100 px-3 py-2 font-medium text-gray-600;
}

.rule-table td {
  @apply h-9 border-b border-gray-100 px-3 py-1.5 text-gray-700;
}

.rule-table tbody tr {
  @apply cursor-pointer bg-white hover:bg-blue-50;
}

.rule-table tbody tr.selected {
  @apply bg-blue-100 hover:bg-blue-100;
}

.rule-cell {
  @apply max-w-64 truncate font-mono;
}

.rule-empty {
  @apply h-20 text-center text-gray-400;
}

/* fill 模式：分区占满父容器剩余高度，空态也垂直填满并双居中 */
.rule-section--fill {
  @apply flex flex-1 flex-col min-h-0;
}

.rule-section--fill .rule-table-wrap {
  @apply flex-1 min-h-0 max-h-none;
}

.rule-section--fill .rule-table.is-empty {
  @apply h-full;
}
</style>
