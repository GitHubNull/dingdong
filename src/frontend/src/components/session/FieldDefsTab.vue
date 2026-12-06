<template>
  <div class="tab-shell">
    <div class="tab-hint">{{ t('session.fieldDefs.hint') }}</div>

    <div class="tab-toolbar">
      <GSearchInput
        v-model="query"
        :placeholder="t('session.fieldDefs.searchPlaceholder')"
        size="sm"
        class="search-field"
      />
      <GButton variant="primary" size="sm" @click="openEditor(null)">
        <template #icon><RiAddLine size="14" /></template>
        {{ t('session.fieldDefs.add') }}
      </GButton>
      <div class="toolbar-io">
        <GButton
          variant="secondary"
          size="sm"
          :disabled="importing || exporting"
          @click="exportTab('fieldDefs')"
        >
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('session.io.export') }}
        </GButton>
        <GButton
          variant="secondary"
          size="sm"
          :disabled="importing || exporting"
          @click="importTab('fieldDefs')"
        >
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('session.io.import') }}
        </GButton>
      </div>
    </div>

    <div class="table-wrap">
      <table v-if="filtered.length" class="defs-table">
        <thead>
          <tr>
            <th class="col-enabled">{{ t('session.fieldDefs.colEnabled') }}</th>
            <th class="col-name">{{ t('session.fieldDefs.colName') }}</th>
            <th class="col-position">{{ t('session.fieldDefs.colPosition') }}</th>
            <th class="col-expression">{{ t('session.fieldDefs.colExpression') }}</th>
            <th class="col-remark">{{ t('session.fieldDefs.colRemark') }}</th>
            <th class="col-actions">{{ t('session.fieldDefs.colActions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="def in filtered" :key="def.id" :class="{ disabled: !def.enabled }">
            <td class="col-enabled">
              <GSwitch :model-value="def.enabled" size="small" @update:model-value="def.enabled = $event" />
            </td>
            <td class="col-name cell-strong">{{ def.fieldName }}</td>
            <td class="col-position">
              <span class="location-chip">{{ t(`session.locations.${def.position}`) }}</span>
            </td>
            <td class="col-expression cell-mono" :title="def.expression">{{ def.expression }}</td>
            <td class="col-remark cell-muted" :title="def.remark">{{ def.remark || '—' }}</td>
            <td class="col-actions">
              <button
                type="button"
                class="row-btn"
                :title="t('session.list.edit')"
                :aria-label="t('session.list.edit')"
                @click="openEditor(def)"
              >
                <RiEditLine size="14" />
              </button>
              <button
                type="button"
                class="row-btn danger"
                :title="t('session.list.delete')"
                :aria-label="t('session.list.delete')"
                @click="deleteTarget = def"
              >
                <RiDeleteBin6Line size="14" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-area">
        <GEmpty :description="config.fieldDefs.length ? t('session.noMatch') : t('session.fieldDefs.empty')">
          <template v-if="!config.fieldDefs.length" #actions>
            <GEmptyAction :icon="RiAddLine" :label="t('session.fieldDefs.add')" @click="openEditor(null)" />
            <GEmptyAction :icon="RiUploadLine" :label="t('session.io.import')" @click="importTab('fieldDefs')" />
          </template>
        </GEmpty>
      </div>
    </div>

    <FieldDefEditorDialog v-model="editorOpen" :def="editing" @save="applyEditorSave" />

    <GConfirm
      :model-value="deleteTarget !== null"
      :title="t('session.fieldDefs.deleteTitle')"
      :content="t('session.fieldDefs.deleteContent', { name: deleteTarget?.fieldName ?? '' })"
      type="warning"
      :confirm-text="t('session.list.delete')"
      :cancel-text="t('common.cancel')"
      @update:model-value="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDeleteBin6Line, RiDownloadLine, RiEditLine, RiUploadLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import FieldDefEditorDialog from '@/components/session/FieldDefEditorDialog.vue'
import { useSessionTabIo } from '@/components/session/useSessionTabIo'
import type { SessionFieldDef } from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const config = sessionStore.config
const { importing, exporting, exportTab, importTab } = useSessionTabIo()

const query = ref('')
const editorOpen = ref(false)
const editing = ref<SessionFieldDef | null>(null)
const deleteTarget = ref<SessionFieldDef | null>(null)

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return config.value.fieldDefs
  return config.value.fieldDefs.filter((def) =>
    [def.fieldName, def.expression, def.remark].some((text) =>
      text.toLowerCase().includes(keyword)
    )
  )
})

function openEditor(def: SessionFieldDef | null): void {
  editing.value = def
  editorOpen.value = true
}

function applyEditorSave(def: SessionFieldDef): void {
  const list = config.value.fieldDefs
  const index = list.findIndex((item) => item.id === def.id)
  if (index >= 0) list.splice(index, 1, def)
  else list.push(def)
  editorOpen.value = false
}

function confirmDelete(): void {
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  config.value.fieldDefs = config.value.fieldDefs.filter((item) => item.id !== target.id)
  // 后端校验方案引用必须存在：删除字段定义时同步清理方案引用
  for (const plan of config.value.plans) {
    plan.fieldIds = plan.fieldIds.filter((id) => id !== target.id)
  }
}
</script>

<style scoped>
.tab-shell {
  @apply flex h-full min-h-0 flex-col p-3;
}

.tab-hint {
  @apply shrink-0 text-[11px] leading-4 text-gray-400;
}

.tab-toolbar {
  @apply mt-2 flex shrink-0 flex-wrap items-center gap-2;
}

.search-field {
  @apply w-72 max-w-full;
}

.toolbar-io {
  @apply ml-auto flex items-center gap-1;
}

.table-wrap {
  @apply mt-2 flex min-h-0 flex-1 flex-col overflow-auto rounded border border-gray-200 bg-white;
}

.defs-table {
  @apply w-full border-collapse text-xs;
}

.defs-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.defs-table td {
  @apply border-b border-gray-100 px-2 py-1;
}

.defs-table tr.disabled td {
  @apply opacity-60;
}

.cell-strong {
  @apply font-medium text-gray-800;
}

.cell-mono {
  @apply truncate font-mono text-gray-600;
}

.cell-muted {
  @apply truncate text-gray-400;
}

.col-enabled {
  width: 60px;
}

.col-name {
  width: 20%;
}

.col-position {
  width: 130px;
}

.col-remark {
  width: 22%;
}

.col-actions {
  width: 76px;
  @apply whitespace-nowrap text-center;
}

.location-chip {
  @apply inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500;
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
