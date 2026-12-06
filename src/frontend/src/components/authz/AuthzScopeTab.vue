<template>
  <div class="scope-tab">
    <AuthzScopeControlCard />

    <section class="card fill-card">
      <div class="panel-head">
        <span class="card-title">{{ t('authz.scope.title') }}</span>
        <GSearchInput
          v-model="keyword"
          :placeholder="t('authz.scope.search')"
          size="sm"
          class="panel-search"
        />
        <GButton variant="primary" size="sm" @click="addEntry">
          <template #icon><RiAddLine size="14" /></template>
          {{ t('authz.scope.addEntry') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="importing" @click="importFile">
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('authz.scope.import') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting" @click="exportFile">
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('authz.scope.export') }}
        </GButton>
        <button class="info-btn" :title="t('authz.test.infoTitle')" @click="helpOpen = true">
          <RiInformationLine size="14" />
        </button>
      </div>
      <div class="card-body">
        <table v-if="filteredEntries.length > 0" class="entry-table">
        <thead>
          <tr>
            <th>{{ t('authz.scope.name') }}</th>
            <th>{{ t('authz.scope.urlPattern') }}</th>
            <th>{{ t('authz.scope.enabled') }}</th>
            <th>{{ t('authz.scope.description') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in filteredEntries" :key="entry.id ?? entry.urlPattern">
            <td>{{ entry.name }}</td>
            <td class="pattern-cell">{{ entry.urlPattern }}</td>
            <td>
              <GSwitch
                :model-value="entry.enabled ?? false"
                size="small"
                @update:model-value="toggleEnabled(entry, $event)"
              />
            </td>
            <td class="desc-cell">{{ entry.description }}</td>
            <td class="action-cell">
              <GButton variant="icon" size="xs" @click="editEntry(entry)">
                {{ t('authz.scope.editEntry') }}
              </GButton>
              <GButton variant="icon" size="xs" class="delete-btn" @click="pendingDelete = entry">
                {{ t('authz.rule.delete') }}
              </GButton>
            </td>
          </tr>
        </tbody>
        </table>
        <div v-else class="empty-area">
          <GEmpty :description="t('authz.scope.empty')">
            <template #actions>
              <button class="empty-action" @click="addEntry">
                <RiAddLine size="26" />
                <span>{{ t('authz.scope.addEntry') }}</span>
              </button>
              <button class="empty-action" @click="importFile">
                <RiUploadLine size="26" />
                <span>{{ t('authz.scope.import') }}</span>
              </button>
            </template>
          </GEmpty>
        </div>
      </div>
    </section>

    <GModal
      :model-value="helpOpen"
      :title="t('authz.test.infoTitle')"
      compact-header
      size="small"
      @update:model-value="helpOpen = false"
    >
      <p class="help-text">{{ t('authz.scope.help') }}</p>
    </GModal>

    <GModal
      v-if="editing !== null"
      :model-value="true"
      :title="editing.id === undefined ? t('authz.scope.addEntry') : t('authz.scope.editEntry')"
      @update:model-value="editing = null"
    >
      <div class="editor-form">
        <div class="row">
          <label class="field-label">{{ t('authz.scope.name') }}</label>
          <GInput v-model="editing.name" size="sm" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.scope.urlPattern') }}</label>
          <GInput v-model="editing.urlPattern" size="sm" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.scope.enabled') }}</label>
          <GSwitch
            :model-value="editing.enabled ?? false"
            size="small"
            @update:model-value="editing!.enabled = $event"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.scope.description') }}</label>
          <GInput v-model="editing.description" size="sm" />
        </div>
      </div>
      <template #footer>
        <GButton variant="secondary" size="sm" @click="editing = null">
          {{ t('common.cancel') }}
        </GButton>
        <GButton variant="primary" size="sm" @click="saveEditing">
          {{ t('common.confirm') }}
        </GButton>
      </template>
    </GModal>

    <GConfirm
      :model-value="pendingDelete !== null"
      :title="t('authz.rule.delete')"
      :content="t('authz.scope.deleteConfirm', { name: pendingDelete?.name ?? '' })"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingDelete = null"
      @confirm="confirmDelete"
    />

    <AuthzImportModeDialog v-model="importModeOpen" @select="confirmImport" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDownloadLine, RiInformationLine, RiUploadLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import AuthzImportModeDialog from '@/components/authz/AuthzImportModeDialog.vue'
import AuthzScopeControlCard from '@/components/authz/AuthzScopeControlCard.vue'
import { exportYamlFile, messageOf, readYamlFile } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import { authzStore } from '@/stores/authz'
import { authzExtStore } from '@/stores/authzExt'
import type { AuthzScopeEntry } from '@/services/api'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const entries = authzExtStore.scopeEntries
const keyword = ref('')
const helpOpen = ref(false)
const editing = ref<AuthzScopeEntry | null>(null)
const pendingDelete = ref<AuthzScopeEntry | null>(null)
const importModeOpen = ref(false)
const pendingImport = ref('')
const importing = ref(false)
const exporting = ref(false)

const filteredEntries = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return entries.value
  return entries.value.filter((entry) =>
    `${entry.name} ${entry.urlPattern} ${entry.description}`.toLowerCase().includes(key)
  )
})

function addEntry(): void {
  editing.value = { name: '', urlPattern: '', enabled: true, description: '' }
}

function editEntry(entry: AuthzScopeEntry): void {
  editing.value = JSON.parse(JSON.stringify(entry)) as AuthzScopeEntry
}

async function toggleEnabled(entry: AuthzScopeEntry, enabled: boolean): Promise<void> {
  await authzExtStore.saveScopeEntry({ ...entry, enabled })
}

async function saveEditing(): Promise<void> {
  const entry = editing.value
  if (!entry) return
  if (!entry.urlPattern.trim()) {
    toastError(t('authz.scope.patternRequired'))
    return
  }
  await authzExtStore.saveScopeEntry(entry)
  editing.value = null
}

async function confirmDelete(): Promise<void> {
  const entry = pendingDelete.value
  pendingDelete.value = null
  if (!entry || entry.id === undefined) return
  await authzExtStore.deleteScopeEntry(entry.id)
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const done = await exportYamlFile(() => apiService.authzExportScopeYaml(), 'authz_scope.yaml')
    if (done) success(t('authz.scope.exported'))
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    exporting.value = false
  }
}

async function importFile(): Promise<void> {
  importing.value = true
  try {
    const yaml = await readYamlFile()
    if (yaml === null) return
    pendingImport.value = yaml
    importModeOpen.value = true
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    importing.value = false
  }
}

async function confirmImport(mode: 'merge' | 'replace'): Promise<void> {
  try {
    const outcome = await apiService.authzImportScopeYaml(pendingImport.value, mode)
    await authzExtStore.loadScopeEntries()
    success(t('authz.importMode.done', { imported: outcome.imported, skipped: outcome.skipped }))
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    pendingImport.value = ''
  }
}

onMounted(() => {
  void authzStore.ensureLoaded()
  void authzExtStore.ensureLoaded()
})
</script>

<style scoped>
.scope-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.card {
  @apply shrink-0 rounded-lg border border-gray-200 bg-white p-3;
}

.fill-card {
  @apply flex min-h-0 flex-1 flex-col;
}

.card-body {
  @apply min-h-0 flex-1 overflow-y-auto;
}

.empty-area {
  @apply flex h-full items-center justify-center;
}

.empty-action {
  @apply mx-1 flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-500 hover:border-blue-400 hover:text-blue-500;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.panel-head {
  @apply mb-2 flex items-center gap-2;
}

.panel-search {
  @apply w-48;
}

.info-btn {
  @apply ml-auto flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-blue-500;
}

.entry-table {
  @apply w-full border-collapse text-left text-[11px];
}

.entry-table th {
  @apply whitespace-nowrap border-b border-gray-200 px-2 py-1.5 font-medium text-gray-500;
}

.entry-table td {
  @apply border-b border-gray-50 px-2 py-1;
}

.pattern-cell {
  @apply max-w-48 truncate font-mono text-gray-600;
}

.desc-cell {
  @apply max-w-48 truncate text-gray-400;
}

.action-cell {
  @apply whitespace-nowrap;
}

.delete-btn {
  @apply text-gray-400 hover:text-red-500;
}

.help-text {
  @apply text-[11px] leading-relaxed text-gray-600;
}

.editor-form {
  @apply flex flex-col gap-2;
}

.row {
  @apply flex items-center gap-2;
}

.field-label {
  @apply w-16 shrink-0 text-[11px] text-gray-500;
}
</style>
