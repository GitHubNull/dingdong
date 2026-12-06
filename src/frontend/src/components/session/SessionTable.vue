<template>
  <div class="table-wrap">
    <table v-if="sessions.length" class="session-table">
      <thead>
        <tr>
          <th class="col-active">{{ t('session.list.colActive') }}</th>
          <th class="col-enabled">{{ t('session.list.colEnabled') }}</th>
          <th class="col-name">{{ t('session.list.colName') }}</th>
          <th class="col-group">{{ t('session.list.colGroup') }}</th>
          <th class="col-desc">{{ t('session.list.colDescription') }}</th>
          <th class="col-fields">{{ t('session.list.colFields') }}</th>
          <th class="col-actions">{{ t('session.list.colActions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="item in sessions"
          :key="item.id"
          :class="{ selected: item.id === selectedId, active: item.active }"
          @click="emit('select', item.id)"
          @dblclick="emit('edit', item)"
        >
          <td class="col-active">
            <input
              type="radio"
              name="session-active"
              class="active-radio"
              :checked="item.active"
              :aria-label="t('session.list.colActive')"
              @change="emit('activate', item)"
            />
          </td>
          <td class="col-enabled">
            <GSwitch
              :model-value="item.enabled"
              size="small"
              @update:model-value="emit('toggle', item, $event)"
            />
          </td>
          <td class="col-name" :title="item.name">{{ item.name }}</td>
          <td class="col-group" :title="item.group">{{ item.group }}</td>
          <td class="col-desc" :title="item.description">{{ item.description }}</td>
          <td class="col-fields">{{ item.fields.length }}</td>
          <td class="col-actions">
            <button
              type="button"
              class="row-btn"
              :title="t('session.list.edit')"
              :aria-label="t('session.list.edit')"
              @click.stop="emit('edit', item)"
            >
              <RiEditLine size="14" />
            </button>
            <button
              type="button"
              class="row-btn danger"
              :title="t('session.list.delete')"
              :aria-label="t('session.list.delete')"
              @click.stop="emit('delete', item)"
            >
              <RiDeleteBin6Line size="14" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty-area">
      <GEmpty :description="t('session.list.empty')">
        <template #actions>
          <GEmptyAction :icon="RiAddLine" :label="t('session.list.add')" @click="emit('add')" />
          <GEmptyAction :icon="RiUploadLine" :label="t('session.list.import')" @click="emit('import')" />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDeleteBin6Line, RiEditLine, RiUploadLine } from '@remixicon/vue'

import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import type { UserSession } from '@/services/api/sessionTypes'

defineProps<{
  sessions: UserSession[]
  selectedId: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
  edit: [session: UserSession]
  delete: [session: UserSession]
  activate: [session: UserSession]
  toggle: [session: UserSession, enabled: boolean]
  add: []
  import: []
}>()

const { t } = useI18n()
</script>

<style scoped>
.table-wrap {
  @apply flex min-h-0 flex-1 flex-col overflow-auto bg-white;
}

.session-table {
  @apply w-full border-collapse text-xs;
}

.session-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.session-table td {
  @apply border-b border-gray-100 px-2 py-1 text-gray-700;
}

.session-table tbody tr {
  @apply cursor-pointer hover:bg-gray-50;
}

.session-table tbody tr.selected {
  @apply bg-blue-50;
}

.session-table tbody tr.active .col-name {
  @apply font-semibold text-emerald-700;
}

.col-active,
.col-enabled {
  @apply w-14 text-center;
}

.col-fields {
  @apply w-16 text-center;
}

.col-actions {
  @apply w-20 whitespace-nowrap text-center;
}

.col-name {
  @apply max-w-[160px] truncate;
}

.col-group {
  @apply max-w-[120px] truncate;
}

.col-desc {
  @apply max-w-[220px] truncate text-gray-500;
}

.active-radio {
  @apply h-3.5 w-3.5 cursor-pointer accent-emerald-600;
}

.row-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600;
}

.row-btn.danger {
  @apply hover:bg-red-50 hover:text-red-500;
}

.empty-area {
  @apply flex flex-1 items-center justify-center;
}
</style>
