<template>
  <div class="tab-shell">
    <div class="tab-hint">{{ t('session.plans.hint') }}</div>

    <div class="tab-toolbar">
      <GSearchInput
        v-model="query"
        :placeholder="t('session.plans.searchPlaceholder')"
        size="sm"
        class="search-field"
      />
      <GButton variant="primary" size="sm" @click="openEditor(null)">
        <template #icon><RiAddLine size="14" /></template>
        {{ t('session.plans.add') }}
      </GButton>
      <div class="toolbar-io">
        <GButton
          variant="secondary"
          size="sm"
          :disabled="importing || exporting"
          @click="exportTab('plans')"
        >
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('session.io.export') }}
        </GButton>
        <GButton
          variant="secondary"
          size="sm"
          :disabled="importing || exporting"
          @click="importTab('plans')"
        >
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('session.io.import') }}
        </GButton>
      </div>
    </div>

    <div class="table-wrap">
      <table v-if="filtered.length" class="plans-table">
        <thead>
          <tr>
            <th class="col-enabled">{{ t('session.plans.colEnabled') }}</th>
            <th class="col-name">{{ t('session.plans.colName') }}</th>
            <th class="col-desc">{{ t('session.plans.colDescription') }}</th>
            <th class="col-patterns">{{ t('session.plans.colPatterns') }}</th>
            <th class="col-fields">{{ t('session.plans.colFields') }}</th>
            <th class="col-actions">{{ t('session.plans.colActions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="plan in filtered" :key="plan.id" :class="{ disabled: !plan.enabled }">
            <td class="col-enabled">
              <GSwitch :model-value="plan.enabled" size="small" @update:model-value="plan.enabled = $event" />
            </td>
            <td class="col-name cell-strong">{{ plan.name }}</td>
            <td class="col-desc cell-muted" :title="plan.description">{{ plan.description || '—' }}</td>
            <td class="col-patterns">
              <span v-if="plan.domainPatterns.length" class="pattern-cell" :title="plan.domainPatterns.join('\n')">
                <span class="pattern-first">{{ plan.domainPatterns[0] }}</span>
                <span v-if="plan.domainPatterns.length > 1" class="count-chip">+{{ plan.domainPatterns.length - 1 }}</span>
              </span>
              <span v-else class="cell-muted">—</span>
            </td>
            <td class="col-fields">
              <span class="count-chip">{{ plan.fieldIds.length }}</span>
            </td>
            <td class="col-actions">
              <button
                type="button"
                class="row-btn"
                :title="t('session.list.edit')"
                :aria-label="t('session.list.edit')"
                @click="openEditor(plan)"
              >
                <RiEditLine size="14" />
              </button>
              <button
                type="button"
                class="row-btn danger"
                :title="t('session.list.delete')"
                :aria-label="t('session.list.delete')"
                @click="deleteTarget = plan"
              >
                <RiDeleteBin6Line size="14" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-area">
        <GEmpty :description="config.plans.length ? t('session.noMatch') : t('session.plans.empty')">
          <template v-if="!config.plans.length" #actions>
            <GEmptyAction :icon="RiAddLine" :label="t('session.plans.add')" @click="openEditor(null)" />
            <GEmptyAction :icon="RiUploadLine" :label="t('session.io.import')" @click="importTab('plans')" />
          </template>
        </GEmpty>
      </div>
    </div>

    <PlanEditorDialog v-model="editorOpen" :plan="editing" @save="applyEditorSave" />

    <GConfirm
      :model-value="deleteTarget !== null"
      :title="t('session.plans.deleteTitle')"
      :content="t('session.plans.deleteContent', { name: deleteTarget?.name ?? '' })"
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
import PlanEditorDialog from '@/components/session/PlanEditorDialog.vue'
import { useSessionTabIo } from '@/components/session/useSessionTabIo'
import type { SessionPlan } from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const config = sessionStore.config
const { importing, exporting, exportTab, importTab } = useSessionTabIo()

const query = ref('')
const editorOpen = ref(false)
const editing = ref<SessionPlan | null>(null)
const deleteTarget = ref<SessionPlan | null>(null)

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return config.value.plans
  return config.value.plans.filter((plan) =>
    [plan.name, plan.description, ...plan.domainPatterns].some((text) =>
      text.toLowerCase().includes(keyword)
    )
  )
})

function openEditor(plan: SessionPlan | null): void {
  editing.value = plan
  editorOpen.value = true
}

function applyEditorSave(plan: SessionPlan): void {
  const list = config.value.plans
  const index = list.findIndex((item) => item.id === plan.id)
  if (index >= 0) list.splice(index, 1, plan)
  else list.push(plan)
  editorOpen.value = false
}

function confirmDelete(): void {
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  config.value.plans = config.value.plans.filter((item) => item.id !== target.id)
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

.plans-table {
  @apply w-full border-collapse text-xs;
}

.plans-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.plans-table td {
  @apply border-b border-gray-100 px-2 py-1;
}

.plans-table tr.disabled td {
  @apply opacity-60;
}

.cell-strong {
  @apply font-medium text-gray-800;
}

.cell-muted {
  @apply truncate text-gray-400;
}

.col-enabled {
  width: 60px;
}

.col-name {
  width: 18%;
}

.col-desc {
  width: 22%;
}

.col-patterns {
  width: 24%;
}

.col-fields {
  width: 76px;
  @apply text-center;
}

.col-actions {
  width: 76px;
  @apply whitespace-nowrap text-center;
}

.pattern-cell {
  @apply flex min-w-0 items-center gap-1;
}

.pattern-first {
  @apply min-w-0 truncate font-mono text-[11px] text-gray-600;
}

.count-chip {
  @apply shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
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
