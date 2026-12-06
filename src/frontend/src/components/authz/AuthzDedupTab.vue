<template>
  <div class="dedup-tab">
    <div class="toolbar">
      <GSearchInput v-model="keyword" :placeholder="t('authz.dedup.expression')" size="sm" class="search" />
      <GButton variant="primary" size="sm" @click="addConfig">
        <template #icon><RiAddLine size="14" /></template>
        {{ t('authz.dedup.add') }}
      </GButton>
      <div class="toolbar-actions">
        <GButton variant="action" size="sm" :disabled="importing" @click="importFile">
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('authz.dedup.import') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting" @click="exportFile">
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('authz.dedup.export') }}
        </GButton>
        <button class="info-btn" :title="t('authz.test.infoTitle')" @click="helpOpen = true">
          <RiInformationLine size="14" />
        </button>
      </div>
    </div>

    <GModal
      :model-value="helpOpen"
      :title="t('authz.test.infoTitle')"
      compact-header
      size="small"
      @update:model-value="helpOpen = false"
    >
      <p class="help-text">{{ t('authz.dedup.hint') }}</p>
    </GModal>

    <table v-if="filtered.length > 0" class="dedup-table">
      <thead>
        <tr>
          <th>#</th>
          <th>{{ t('authz.dedup.strategy') }}</th>
          <th>{{ t('authz.dedup.expression') }}</th>
          <th>{{ t('authz.dedup.keepPolicy') }}</th>
          <th>{{ t('authz.dedup.priority') }}</th>
          <th>{{ t('authz.dedup.enabled') }}</th>
          <th>{{ t('authz.dedup.storage') }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(item, index) in filtered" :key="item.id ?? index">
          <td>{{ index + 1 }}</td>
          <td>{{ t('authz.dedup.strategies.' + item.strategy) }}</td>
          <td class="expr-cell">{{ item.expression || '-' }}</td>
          <td>{{ t('authz.dedup.keep.' + (item.keepPolicy ?? 'FIRST')) }}</td>
          <td>{{ item.priority ?? 0 }}</td>
          <td>
            <GSwitch
              :model-value="item.enabled ?? false"
              size="small"
              @update:model-value="toggleEnabled(item, $event)"
            />
          </td>
          <td>{{ item.storage === 'global' ? t('authz.dedup.storageGlobal') : t('authz.dedup.storageProject') }}</td>
          <td class="action-cell">
            <GButton variant="icon" size="xs" @click="editConfig(item)">
              {{ t('authz.dedup.edit') }}
            </GButton>
            <GButton variant="icon" size="xs" class="delete-btn" @click="pendingDelete = item">
              {{ t('authz.rule.delete') }}
            </GButton>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty-area">
      <GEmpty :description="t('authz.dedup.empty')">
        <template #actions>
          <button class="empty-action" @click="addConfig">
            <RiAddLine size="26" />
            <span>{{ t('authz.dedup.add') }}</span>
          </button>
          <button class="empty-action" @click="importFile">
            <RiUploadLine size="26" />
            <span>{{ t('authz.dedup.import') }}</span>
          </button>
        </template>
      </GEmpty>
    </div>

    <GModal
      v-if="editing !== null"
      :model-value="true"
      :title="editing.id === undefined ? t('authz.dedup.add') : t('authz.dedup.edit')"
      :width="560"
      compact-header
      @update:model-value="editing = null"
    >
      <div class="editor-form">
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.strategy') }}</label>
          <GSelect
            :model-value="editing.strategy"
            :options="strategyOptions"
            class="flex-1"
            @update:model-value="updateStrategy(String($event))"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.expression') }}</label>
          <GInput
            :model-value="editing.expression ?? ''"
            :disabled="!expressionNeeded"
            :placeholder="t('authz.dedup.expressionHint')"
            class="flex-1"
            @update:model-value="editing!.expression = $event"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.keepPolicy') }}</label>
          <GSelect
            :model-value="editing.keepPolicy ?? 'FIRST'"
            :options="keepOptions"
            class="flex-1"
            @update:model-value="editing!.keepPolicy = $event as AuthzDedupConfig['keepPolicy']"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.priority') }}</label>
          <GInput
            :model-value="String(editing.priority ?? 0)"
            type="number"
            class="flex-1"
            @update:model-value="editing!.priority = Number($event) || 0"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.enabled') }}</label>
          <GSwitch
            :model-value="editing.enabled ?? false"
            size="small"
            @update:model-value="editing!.enabled = $event"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.dedup.storage') }}</label>
          <GSelect
            :model-value="editing.storage ?? 'project'"
            :options="storageOptions"
            class="flex-1"
            @update:model-value="editing!.storage = $event as AuthzDedupConfig['storage']"
          />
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
      :content="t('authz.dedup.deleteConfirm')"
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
import GSelect from '@/components/ui/basic/GSelect.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import AuthzImportModeDialog from '@/components/authz/AuthzImportModeDialog.vue'
import { exportYamlFile, messageOf, readYamlFile } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import type { AuthzDedupConfig } from '@/services/api'
import { authzExtStore } from '@/stores/authzExt'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const STRATEGIES = ['PATH', 'API', 'JSON_BODY_FIELD', 'XML_BODY_FIELD', 'FORM_FIELD', 'URL_PARAM'] as const
const EXPRESSION_STRATEGIES: readonly string[] = ['JSON_BODY_FIELD', 'XML_BODY_FIELD', 'FORM_FIELD', 'URL_PARAM']

const configs = authzExtStore.dedupConfigs
const keyword = ref('')
const editing = ref<AuthzDedupConfig | null>(null)
const helpOpen = ref(false)
const pendingDelete = ref<AuthzDedupConfig | null>(null)
const importModeOpen = ref(false)
const pendingImport = ref('')
const importing = ref(false)
const exporting = ref(false)

const strategyOptions = computed(() =>
  STRATEGIES.map((strategy) => ({ value: strategy, label: t('authz.dedup.strategies.' + strategy) }))
)
const keepOptions = computed(() =>
  (['FIRST', 'LAST', 'MIDDLE'] as const).map((keep) => ({ value: keep, label: t('authz.dedup.keep.' + keep) }))
)
const storageOptions = computed(() => [
  { value: 'global', label: t('authz.dedup.storageGlobal') },
  { value: 'project', label: t('authz.dedup.storageProject') }
])
const expressionNeeded = computed(() =>
  editing.value !== null && EXPRESSION_STRATEGIES.includes(editing.value.strategy)
)
const filtered = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return configs.value
  return configs.value.filter((item) => {
    const label = t('authz.dedup.strategies.' + item.strategy).toLowerCase()
    return item.strategy.toLowerCase().includes(key) || label.includes(key) ||
      (item.expression ?? '').toLowerCase().includes(key)
  })
})

function addConfig(): void {
  editing.value = { strategy: 'PATH', expression: '', keepPolicy: 'FIRST', priority: 10, enabled: true, storage: 'project' }
}

function editConfig(item: AuthzDedupConfig): void {
  editing.value = JSON.parse(JSON.stringify(item)) as AuthzDedupConfig
}

function updateStrategy(strategy: string): void {
  const current = editing.value
  if (!current) return
  current.strategy = strategy as AuthzDedupConfig['strategy']
  if (!EXPRESSION_STRATEGIES.includes(strategy)) current.expression = ''
}

async function toggleEnabled(item: AuthzDedupConfig, enabled: boolean): Promise<void> {
  await authzExtStore.saveDedupConfig({ ...item, enabled })
}

async function saveEditing(): Promise<void> {
  const item = editing.value
  if (!item) return
  if (EXPRESSION_STRATEGIES.includes(item.strategy) && !(item.expression ?? '').trim()) {
    toastError(t('authz.dedup.expressionRequired'))
    return
  }
  await authzExtStore.saveDedupConfig(item)
  editing.value = null
}

async function confirmDelete(): Promise<void> {
  const item = pendingDelete.value
  pendingDelete.value = null
  if (!item || item.id === undefined) return
  await authzExtStore.deleteDedupConfig(item.id)
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const done = await exportYamlFile(() => apiService.authzExportDedupYaml(), 'dedup_configs.yaml')
    if (done) success(t('authz.dedup.exported'))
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
    const outcome = await apiService.authzImportDedupYaml(pendingImport.value, mode)
    await authzExtStore.loadDedupConfigs()
    success(t('authz.importMode.done', { imported: outcome.imported, skipped: outcome.skipped }))
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    pendingImport.value = ''
  }
}

onMounted(() => {
  void authzExtStore.ensureLoaded()
})
</script>

<style scoped>
.dedup-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.toolbar {
  @apply flex shrink-0 items-center gap-2;
}

.toolbar-actions {
  @apply ml-auto flex items-center gap-2;
}

.info-btn {
  @apply flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-blue-500;
}

.help-text {
  @apply text-[11px] leading-relaxed text-gray-600;
}

.search {
  @apply w-[28rem] max-w-full;
}

.empty-area {
  @apply flex flex-1 items-center justify-center;
}

.empty-action {
  @apply mx-1 flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-500 hover:border-blue-400 hover:text-blue-500;
}

.dedup-table {
  @apply w-full border-collapse text-left text-[11px];
}

.dedup-table th {
  @apply whitespace-nowrap border-b border-gray-200 px-2 py-1.5 font-medium text-gray-500;
}

.dedup-table td {
  @apply border-b border-gray-50 px-2 py-1;
}

.expr-cell {
  @apply max-w-40 truncate font-mono text-gray-600;
}

.action-cell {
  @apply whitespace-nowrap;
}

.delete-btn {
  @apply text-gray-400 hover:text-red-500;
}

.editor-form {
  @apply flex flex-col gap-3 py-1;
}

.row {
  @apply flex items-center gap-3;
}

.field-label {
  @apply w-20 shrink-0 text-xs text-gray-500;
}
</style>
