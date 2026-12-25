<template>
  <div class="tab-shell">
    <div class="tab-hint">{{ t('session.defaults.hint') }}</div>

    <section class="defaults-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.defaults.builtinTitle') }}</h4>
        <GSearchInput
          v-model="builtinQuery"
          size="sm"
          class="card-search"
          :placeholder="t('session.defaults.searchBuiltin')"
        />
        <span class="count-chip">{{ builtinFiltered.length }}</span>
      </div>
      <DefaultFieldsTable
        :fields="builtinFiltered"
        source="builtin"
        :empty-description="builtinEmptyDescription"
      />
    </section>

    <section class="defaults-card defaults-card--fill">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.defaults.customTitle') }}</h4>
        <GSearchInput
          v-model="customQuery"
          size="sm"
          class="card-search"
          :placeholder="t('session.defaults.searchCustom')"
        />
        <GButton variant="primary" size="sm" @click="openEditor(null)">
          <template #icon><DdPlus size="14" /></template>
          {{ t('session.defaults.addCustom') }}
        </GButton>
        <div class="head-io">
          <GButton
            variant="secondary"
            size="sm"
            :disabled="importing || exporting"
            @click="exportTab('defaultFields')"
          >
            <template #icon><DdDownload size="14" /></template>
            {{ t('session.io.export') }}
          </GButton>
          <GButton
            variant="secondary"
            size="sm"
            :disabled="importing || exporting"
            @click="importTab('defaultFields')"
          >
            <template #icon><DdUpload size="14" /></template>
            {{ t('session.io.import') }}
          </GButton>
        </div>
      </div>
      <DefaultFieldsTable
        fill
        has-actions
        show-empty-actions
        :fields="customFiltered"
        source="custom"
        :empty-description="customEmptyDescription"
        :add-label="t('session.defaults.addCustom')"
        :import-label="t('session.io.import')"
        @add="openEditor(null)"
        @import="importTab('defaultFields')"
        @edit="openEditorAt"
        @remove="deleteTarget = $event"
      />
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
          <GSelect
            class="field-select"
            :model-value="draft.location"
            :options="locationOptions"
            @update:model-value="setDraftLocation"
          />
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
      :model-value="deleteTarget !== null"
      :title="t('session.defaults.deleteTitle')"
      :content="t('session.defaults.deleteContent', { name: deleteTarget?.name ?? '' })"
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
import { DdDownload, DdPlus, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import DefaultFieldsTable from '@/components/session/DefaultFieldsTable.vue'
import { useSessionTabIo } from '@/components/session/useSessionTabIo'
import {
  SESSION_LOCATIONS,
  type SessionDefaultField,
  type SessionLocation
} from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const config = sessionStore.config
const { importing, exporting, exportTab, importTab } = useSessionTabIo()

const builtinQuery = ref('')
const customQuery = ref('')

const builtinFields = computed(() => config.value.defaultFields.filter((field) => field.builtin))
const customFields = computed(() => config.value.defaultFields.filter((field) => !field.builtin))

function matches(field: SessionDefaultField, raw: string): boolean {
  const keyword = raw.trim().toLowerCase()
  if (!keyword) return true
  return [field.name, field.expression, t(`session.locations.${field.location}`)].some((text) =>
    text.toLowerCase().includes(keyword)
  )
}

const builtinFiltered = computed(() =>
  builtinFields.value.filter((field) => matches(field, builtinQuery.value))
)
const customFiltered = computed(() =>
  customFields.value.filter((field) => matches(field, customQuery.value))
)

const builtinEmptyDescription = computed(() =>
  builtinQuery.value.trim()
    ? t('session.noMatch')
    : t('session.defaults.emptyBuiltin')
)
const customEmptyDescription = computed(() =>
  customQuery.value.trim()
    ? t('session.noMatch')
    : t('session.defaults.emptyCustom')
)

const editorOpen = ref(false)
const editorIndex = ref<number | null>(null)
const draft = ref<SessionDefaultField | null>(null)
const nameInvalid = ref(false)
const expressionInvalid = ref(false)
const deleteTarget = ref<SessionDefaultField | null>(null)

const expressionHint = computed(() =>
  draft.value?.location === 'header'
    ? t('session.defaults.expressionHeaderHint')
    : t('session.defaults.expressionBodyHint')
)
const locationOptions = computed(() =>
  SESSION_LOCATIONS.map(location => ({ value: location, label: t(`session.locations.${location}`) }))
)

function setDraftLocation(value: string | number): void {
  if (draft.value) draft.value.location = value as SessionLocation
}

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
      id: sessionStore.newId(),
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

function openEditorAt(field: SessionDefaultField): void {
  const index = customFields.value.indexOf(field)
  if (index >= 0) openEditor(index)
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
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  config.value.defaultFields = config.value.defaultFields.filter((field) => field !== target)
  for (const plan of config.value.plans) {
    plan.fieldIds = plan.fieldIds.filter((id) => id !== target.id)
  }
}
</script>

<style scoped>
.tab-shell {
  @apply flex h-full min-h-0 flex-col gap-3 p-3;
}

.tab-hint {
  @apply shrink-0 text-[11px] leading-4 text-gray-400;
}

.defaults-card {
  @apply flex min-h-0 flex-col rounded border border-gray-200 bg-white;
}

.defaults-card--fill {
  @apply min-h-[220px] flex-1;
}

.card-head {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.card-search {
  @apply w-56 max-w-full;
}

.count-chip {
  @apply ml-auto rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}

.head-io {
  @apply ml-auto flex items-center gap-1;
}

/* 内置卡：表格区限高内滚（子组件根节点继承父级 scoped 属性） */
.defaults-card:not(.defaults-card--fill) .df-wrap {
  max-height: 300px;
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

.field-select :deep(.g-select) {
  @apply w-full rounded border border-gray-300 bg-white text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
  padding: 0.25rem 1.5rem 0.25rem 0.5rem;
}

.field-select :deep(.g-select__arrow) {
  right: 0.375rem;
}

.form-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>
