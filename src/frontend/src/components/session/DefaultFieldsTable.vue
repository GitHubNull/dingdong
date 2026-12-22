<template>
  <div class="df-wrap" :class="{ 'df-wrap--fill': fill }">
    <GDataTable class="df-datatable" :value="sortedFields" data-key="id">
      <template #empty>
        <div class="df-empty">
          <GEmpty :description="emptyDescription">
            <template v-if="showEmptyActions" #actions>
              <GEmptyAction :icon="DdPlus" :label="addLabel" @click="emit('add')" />
              <GEmptyAction :icon="DdUpload" :label="importLabel" @click="emit('import')" />
            </template>
          </GEmpty>
        </div>
      </template>

      <GColumn field="name" :header="t('session.defaults.colName')" :style="{ width: '22%' }" body-class="cell-strong">
        <template #header>
          <button
            type="button"
            class="sort-btn"
            :title="t('session.defaults.sortTitle')"
            @click="onSort('name')"
          >
            {{ t('session.defaults.colName') }}
            <DdSortAsc v-if="sortKey === 'name' && sortDir === 'asc'" size="12" />
            <DdSortDesc v-else-if="sortKey === 'name' && sortDir === 'desc'" size="12" />
            <DdSort v-else size="12" class="sort-idle" />
          </button>
        </template>
        <template #body="{ data }">{{ data.name }}</template>
      </GColumn>

      <GColumn
        field="location"
        :header="t('session.defaults.colPosition')"
        :style="{ width: '130px' }"
      >
        <template #header>
          <button
            type="button"
            class="sort-btn"
            :title="t('session.defaults.sortTitle')"
            @click="onSort('position')"
          >
            {{ t('session.defaults.colPosition') }}
            <DdSortAsc v-if="sortKey === 'position' && sortDir === 'asc'" size="12" />
            <DdSortDesc v-else-if="sortKey === 'position' && sortDir === 'desc'" size="12" />
            <DdSort v-else size="12" class="sort-idle" />
          </button>
        </template>
        <template #body="{ data }">
          <span class="location-chip">{{ t(`session.locations.${data.location}`) }}</span>
        </template>
      </GColumn>

      <GColumn
        field="expression"
        :header="t('session.defaults.colExpression')"
        body-class="cell-mono"
      >
        <template #header>
          <button
            type="button"
            class="sort-btn"
            :title="t('session.defaults.sortTitle')"
            @click="onSort('expression')"
          >
            {{ t('session.defaults.colExpression') }}
            <DdSortAsc v-if="sortKey === 'expression' && sortDir === 'asc'" size="12" />
            <DdSortDesc v-else-if="sortKey === 'expression' && sortDir === 'desc'" size="12" />
            <DdSort v-else size="12" class="sort-idle" />
          </button>
        </template>
        <template #body="{ data }">{{ data.expression }}</template>
      </GColumn>

      <GColumn
        field="builtin"
        :header="t('session.defaults.colSource')"
        :style="{ width: '90px' }"
      >
        <template #header>
          <button
            type="button"
            class="sort-btn"
            :title="t('session.defaults.sortTitle')"
            @click="onSort('source')"
          >
            {{ t('session.defaults.colSource') }}
            <DdSortAsc v-if="sortKey === 'source' && sortDir === 'asc'" size="12" />
            <DdSortDesc v-else-if="sortKey === 'source' && sortDir === 'desc'" size="12" />
            <DdSort v-else size="12" class="sort-idle" />
          </button>
        </template>
        <template #body="{ data }">
          <span class="source-badge" :class="{ builtin: data.builtin }">
            {{ data.builtin ? t('session.defaults.builtinBadge') : t('session.defaults.customBadge') }}
          </span>
        </template>
      </GColumn>

      <GColumn v-if="hasActions" :style="{ width: '76px' }">
        <template #header>
          <span class="col-actions-header">{{ t('session.defaults.colActions') }}</span>
        </template>
        <template #body="{ data }">
          <span class="row-actions">
            <button
              type="button"
              class="row-btn"
              :title="t('session.list.edit')"
              :aria-label="t('session.list.edit')"
              @click="emit('edit', data)"
            >
              <DdEdit size="14" />
            </button>
            <button
              type="button"
              class="row-btn danger"
              :title="t('session.list.delete')"
              :aria-label="t('session.list.delete')"
              @click="emit('remove', data)"
            >
              <DdDelete size="14" />
            </button>
          </span>
        </template>
      </GColumn>
    </GDataTable>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdEdit, DdPlus, DdSort, DdSortAsc, DdSortDesc, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GColumn from 'dingdong-ui/components/display/GColumn.vue'
import GDataTable from 'dingdong-ui/components/display/GDataTable.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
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

const sortedFields = computed(() =>
  sortDefaultFields(props.fields, sortState.value, (field) =>
    t(`session.locations.${field.location}`)
  )
)

function onSort(key: DefaultFieldSortKey): void {
  sortState.value = cycleDefaultFieldSort(sortState.value, key)
}
</script>

<style scoped>
.df-wrap {
  @apply min-h-0 overflow-auto;
}

.df-datatable.df-datatable :deep(.g-datatable__table) {
  @apply w-full border-collapse text-xs;
  table-layout: fixed;
}

.df-datatable.df-datatable :deep(.g-datatable__thead) {
  @apply sticky top-0 z-10 bg-white;
}

.df-datatable.df-datatable :deep(.g-datatable__header-cell) {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-white px-2 py-1.5 text-left text-xs font-medium text-gray-500;
}

.df-datatable.df-datatable :deep(.g-datatable__cell) {
  @apply border-b border-gray-100 px-2 py-1 text-xs;
}

.df-datatable.df-datatable :deep(.g-datatable__empty-row > td) {
  @apply p-0 border-0;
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

.col-actions-header {
  @apply block text-center;
}

.row-actions {
  @apply flex items-center justify-center whitespace-nowrap;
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
