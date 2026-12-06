<template>
  <div class="df-wrap" :class="{ 'df-wrap--fill': fill }">
    <table v-if="sortedFields.length" class="df-table">
      <thead>
        <tr>
          <th v-for="col in columns" :key="col.key" :class="col.cls" :aria-sort="ariaSort(col.key)">
            <button
              type="button"
              class="sort-btn"
              :title="t('session.defaults.sortTitle')"
              @click="onSort(col.key)"
            >
              {{ col.label }}
              <RiSortAsc v-if="sortKey === col.key && sortDir === 'asc'" size="12" />
              <RiSortDesc v-else-if="sortKey === col.key && sortDir === 'desc'" size="12" />
              <RiArrowUpDownLine v-else size="12" class="sort-idle" />
            </button>
          </th>
          <th v-if="hasActions" class="col-actions">{{ t('session.defaults.colActions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="field in sortedFields" :key="`${field.location}:${field.name}:${field.expression}`">
          <td class="col-name cell-strong">{{ field.name }}</td>
          <td class="col-position">
            <span class="location-chip">{{ t(`session.locations.${field.location}`) }}</span>
          </td>
          <td class="col-expression cell-mono">{{ field.expression }}</td>
          <td class="col-source">
            <span class="source-badge" :class="{ builtin: field.builtin }">
              {{ field.builtin ? t('session.defaults.builtinBadge') : t('session.defaults.customBadge') }}
            </span>
          </td>
          <td v-if="hasActions" class="col-actions">
            <button
              type="button"
              class="row-btn"
              :title="t('session.list.edit')"
              :aria-label="t('session.list.edit')"
              @click="emit('edit', field)"
            >
              <RiEditLine size="14" />
            </button>
            <button
              type="button"
              class="row-btn danger"
              :title="t('session.list.delete')"
              :aria-label="t('session.list.delete')"
              @click="emit('remove', field)"
            >
              <RiDeleteBin6Line size="14" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="df-empty">
      <GEmpty :description="emptyDescription">
        <template v-if="showEmptyActions" #actions>
          <GEmptyAction :icon="RiAddLine" :label="addLabel" @click="emit('add')" />
          <GEmptyAction :icon="RiUploadLine" :label="importLabel" @click="emit('import')" />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiArrowUpDownLine,
  RiDeleteBin6Line,
  RiEditLine,
  RiSortAsc,
  RiSortDesc,
  RiUploadLine
} from '@remixicon/vue'

import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import type { SessionDefaultField } from '@/services/api/sessionTypes'
import {
  cycleDefaultFieldSort,
  DEFAULT_FIELD_SORT,
  sortDefaultFields,
  type DefaultFieldSortKey
} from '@/components/session/useDefaultFieldSort'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    fields: SessionDefaultField[]
    source: 'builtin' | 'custom'
    emptyDescription: string
    hasActions?: boolean
    fill?: boolean
    showEmptyActions?: boolean
    addLabel?: string
    importLabel?: string
  }>(),
  { hasActions: false, fill: false, showEmptyActions: false, addLabel: '', importLabel: '' }
)

const emit = defineEmits<{
  add: []
  import: []
  edit: [field: SessionDefaultField]
  remove: [field: SessionDefaultField]
}>()

const sortState = ref({ ...DEFAULT_FIELD_SORT })
const sortKey = computed(() => sortState.value.key)
const sortDir = computed(() => sortState.value.dir)

const columns = computed(() => [
  { key: 'name' as const, label: t('session.defaults.colName'), cls: 'col-name' },
  { key: 'position' as const, label: t('session.defaults.colPosition'), cls: 'col-position' },
  { key: 'expression' as const, label: t('session.defaults.colExpression'), cls: 'col-expression' },
  { key: 'source' as const, label: t('session.defaults.colSource'), cls: 'col-source' }
])

const sortedFields = computed(() =>
  sortDefaultFields(props.fields, sortState.value, (field) =>
    t(`session.locations.${field.location}`)
  )
)

function onSort(key: DefaultFieldSortKey): void {
  sortState.value = cycleDefaultFieldSort(sortState.value, key)
}

function ariaSort(key: DefaultFieldSortKey): 'ascending' | 'descending' | 'none' {
  if (sortState.value.key !== key) return 'none'
  return sortState.value.dir === 'asc' ? 'ascending' : 'descending'
}
</script>

<style scoped>
.df-wrap {
  @apply min-h-0 overflow-auto;
}

.df-table {
  @apply w-full border-collapse text-xs;
}

.df-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-white px-2 py-1.5 text-left font-medium text-gray-500;
}

.df-table td {
  @apply border-b border-gray-100 px-2 py-1;
}

.sort-btn {
  @apply inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700;
}

.sort-idle {
  @apply text-gray-300;
}

.cell-strong {
  @apply font-medium text-gray-800;
}

.cell-mono {
  @apply font-mono text-gray-600;
}

.col-name {
  width: 22%;
}

.col-position {
  width: 130px;
}

.col-source {
  width: 90px;
}

.col-actions {
  width: 76px;
  @apply whitespace-nowrap text-center;
}

.location-chip {
  @apply inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500;
}

.source-badge {
  @apply rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600;
}

.source-badge.builtin {
  @apply bg-gray-100 text-gray-500;
}

.row-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600;
}

.row-btn.danger {
  @apply hover:bg-red-50 hover:text-red-500;
}

.df-empty {
  @apply flex items-center justify-center px-2 py-2;
}

.df-wrap--fill {
  @apply flex flex-1 flex-col;
}

.df-wrap--fill .df-empty {
  @apply h-full flex-1;
}
</style>
