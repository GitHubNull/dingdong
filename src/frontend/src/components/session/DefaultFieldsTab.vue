<template>
  <div class="tab-scroll">
    <div class="tab-hint">{{ t('session.defaults.hint') }}</div>

    <section class="defaults-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.defaults.builtinTitle') }}</h4>
        <span class="count-chip">{{ builtinFields.length }}</span>
      </div>
      <div class="card-table-wrap">
        <table class="defaults-table">
          <thead>
            <tr>
              <th class="col-name">{{ t('session.defaults.colName') }}</th>
              <th class="col-position">{{ t('session.defaults.colPosition') }}</th>
              <th class="col-expression">{{ t('session.defaults.colExpression') }}</th>
              <th class="col-source">{{ t('session.defaults.colSource') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="field in builtinFields" :key="`${field.location}:${field.name}:${field.expression}`">
              <td class="col-name cell-strong">{{ field.name }}</td>
              <td class="col-position">
                <span class="location-chip">{{ t(`session.locations.${field.location}`) }}</span>
              </td>
              <td class="col-expression cell-mono">{{ field.expression }}</td>
              <td class="col-source"><span class="source-badge builtin">{{ t('session.defaults.builtinBadge') }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="defaults-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.defaults.customTitle') }}</h4>
        <GButton variant="primary" size="sm" @click="openEditor(null)">
          <template #icon><RiAddLine size="14" /></template>
          {{ t('session.defaults.addCustom') }}
        </GButton>
      </div>
      <div class="card-table-wrap">
        <table v-if="customFields.length" class="defaults-table">
          <thead>
            <tr>
              <th class="col-name">{{ t('session.defaults.colName') }}</th>
              <th class="col-position">{{ t('session.defaults.colPosition') }}</th>
              <th class="col-expression">{{ t('session.defaults.colExpression') }}</th>
              <th class="col-source">{{ t('session.defaults.colSource') }}</th>
              <th class="col-actions">{{ t('session.defaults.colActions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(field, index) in customFields" :key="`${field.sortOrder}:${field.name}`">
              <td class="col-name cell-strong">{{ field.name }}</td>
              <td class="col-position">
                <span class="location-chip">{{ t(`session.locations.${field.location}`) }}</span>
              </td>
              <td class="col-expression cell-mono">{{ field.expression }}</td>
              <td class="col-source"><span class="source-badge">{{ t('session.defaults.customBadge') }}</span></td>
              <td class="col-actions">
                <button
                  type="button"
                  class="row-btn"
                  :title="t('session.list.edit')"
                  :aria-label="t('session.list.edit')"
                  @click="openEditor(index)"
                >
                  <RiEditLine size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn danger"
                  :title="t('session.list.delete')"
                  :aria-label="t('session.list.delete')"
                  @click="deleteIndex = index"
                >
                  <RiDeleteBin6Line size="14" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="table-empty">
          <GEmpty size="small" :description="t('session.defaults.emptyCustom')">
            <template #actions>
              <GEmptyAction :icon="RiAddLine" :label="t('session.defaults.addCustom')" @click="openEditor(null)" />
            </template>
          </GEmpty>
        </div>
      </div>
    </section>

    <GModal
      v-model="editorOpen"
      :title="editorIndex === null ? t('session.defaults.addTitle') : t('session.defaults.editTitle')"
      size="small"
      :width="560"
      compact
    >
      <div v-if="draft" class="editor-body">
        <label class="field">
          <span class="field-label">{{ t('session.defaults.name') }}</span>
          <input
            v-model="draft.name"
            type="text"
            class="g-input"
            :class="{ invalid: nameInvalid }"
            :placeholder="t('session.defaults.namePlaceholder')"
          />
        </label>
        <label class="field">
          <span class="field-label">{{ t('session.defaults.position') }}</span>
          <select v-model="draft.location" class="g-input">
            <option v-for="location in SESSION_LOCATIONS" :key="location" :value="location">
              {{ t(`session.locations.${location}`) }}
            </option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">{{ t('session.defaults.expression') }}</span>
          <input
            v-model="draft.expression"
            type="text"
            class="g-input mono"
            :class="{ invalid: expressionInvalid }"
            :placeholder="expressionHint"
          />
          <small class="field-hint">{{ expressionHint }}</small>
        </label>
      </div>
      <template #footer>
        <span v-if="nameInvalid" class="form-error">{{ t('session.defaults.nameRequired') }}</span>
        <span v-else-if="expressionInvalid" class="form-error">{{ t('session.defaults.expressionRequired') }}</span>
        <GButton variant="secondary" size="sm" @click="editorOpen = false">
          {{ t('common.cancel') }}
        </GButton>
        <GButton variant="primary" size="sm" @click="applyEditorSave">
          {{ t('common.save') }}
        </GButton>
      </template>
    </GModal>

    <GConfirm
      :model-value="deleteIndex !== null"
      :title="t('session.defaults.deleteTitle')"
      :content="t('session.defaults.deleteContent', { name: deleteTargetName })"
      type="warning"
      :confirm-text="t('session.list.delete')"
      :cancel-text="t('common.cancel')"
      @update:model-value="deleteIndex = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDeleteBin6Line, RiEditLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import {
  SESSION_LOCATIONS,
  type SessionDefaultField,
  type SessionLocation
} from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const config = sessionStore.config

const builtinFields = computed(() => config.value.defaultFields.filter((field) => field.builtin))
const customFields = computed(() => config.value.defaultFields.filter((field) => !field.builtin))

const editorOpen = ref(false)
const editorIndex = ref<number | null>(null)
const draft = ref<SessionDefaultField | null>(null)
const nameInvalid = ref(false)
const expressionInvalid = ref(false)
const deleteIndex = ref<number | null>(null)

const expressionHint = computed(() =>
  draft.value?.location === 'header'
    ? t('session.defaults.expressionHeaderHint')
    : t('session.defaults.expressionBodyHint')
)

const deleteTargetName = computed(() =>
  deleteIndex.value === null ? '' : (customFields.value[deleteIndex.value]?.name ?? '')
)

function nextSortOrder(): number {
  const max = config.value.defaultFields.reduce((acc, field) => Math.max(acc, field.sortOrder), 0)
  return max + 1
}

function openEditor(customIndex: number | null): void {
  editorIndex.value = customIndex
  nameInvalid.value = false
  expressionInvalid.value = false
  if (customIndex === null) {
    draft.value = {
      name: t('session.defaults.defaultName', { index: customFields.value.length + 1 }),
      location: 'header' as SessionLocation,
      expression: '',
      builtin: false,
      sortOrder: nextSortOrder()
    }
  } else {
    draft.value = JSON.parse(
      JSON.stringify(customFields.value[customIndex])
    ) as SessionDefaultField
  }
  editorOpen.value = true
}

function applyEditorSave(): void {
  const current = draft.value
  if (!current) return
  const name = current.name.trim()
  const expression = current.expression.trim()
  nameInvalid.value = !name
  expressionInvalid.value = !expression
  if (nameInvalid.value || expressionInvalid.value) return
  const updated: SessionDefaultField = { ...current, name, expression }
  if (editorIndex.value === null) {
    config.value.defaultFields.push(updated)
  } else {
    const target = customFields.value[editorIndex.value]
    const listIndex = config.value.defaultFields.indexOf(target)
    if (listIndex >= 0) config.value.defaultFields.splice(listIndex, 1, updated)
  }
  editorOpen.value = false
}

function confirmDelete(): void {
  const index = deleteIndex.value
  deleteIndex.value = null
  if (index === null) return
  const target = customFields.value[index]
  if (!target) return
  config.value.defaultFields = config.value.defaultFields.filter((field) => field !== target)
}
</script>

<style scoped>
.tab-scroll {
  @apply flex h-full min-h-0 flex-col gap-3 overflow-auto p-3;
}

.tab-hint {
  @apply shrink-0 text-[11px] leading-4 text-gray-400;
}

.defaults-card {
  @apply flex min-h-0 flex-col rounded border border-gray-200 bg-white;
}

.card-head {
  @apply flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.count-chip {
  @apply rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}

.card-table-wrap {
  @apply overflow-auto;
  max-height: 300px;
}

.defaults-table {
  @apply w-full border-collapse text-xs;
}

.defaults-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-white px-2 py-1.5 text-left font-medium text-gray-500;
}

.defaults-table td {
  @apply border-b border-gray-100 px-2 py-1;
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

.table-empty {
  @apply flex items-center justify-center px-2 py-2;
}

.editor-body {
  @apply flex flex-col gap-3 px-4 py-3;
}

.field {
  @apply flex min-w-0 flex-col gap-1;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-hint {
  @apply text-[10px] leading-4 text-gray-400;
}

.g-input {
  @apply w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
}

.g-input.mono {
  @apply font-mono;
}

.g-input.invalid {
  @apply border-red-400;
}

.form-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>
