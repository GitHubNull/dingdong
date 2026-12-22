<template>
  <div class="api-tab">
    <div class="toolbar">
      <GSearchInput v-model="keyword" :placeholder="t('authz.api.search')" size="sm" class="search" />
      <GButton variant="primary" size="sm" @click="addRule">
        <template #icon><DdPlus size="14" /></template>
        {{ t('authz.api.add') }}
      </GButton>
      <GButton variant="secondary" size="sm" @click="reextractOpen = true">
        <template #icon><DdRefresh size="14" /></template>
        {{ t('authz.api.reextract') }}
      </GButton>
      <div class="toolbar-actions">
        <GButton variant="action" size="sm" :disabled="importing" @click="importFile">
          <template #icon><DdUpload size="14" /></template>
          {{ t('authz.api.import') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting" @click="exportFile">
          <template #icon><DdDownload size="14" /></template>
          {{ t('authz.api.export') }}
        </GButton>
        <GButton variant="secondary" size="sm" @click="testOpen = true">
          <template #icon><DdFlask size="14" /></template>
          {{ t('authz.api.testTitle') }}
        </GButton>
        <button class="info-btn" :title="t('authz.test.infoTitle')" @click="helpOpen = true">
          <DdInfo size="14" />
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
      <p class="help-text">{{ t('authz.api.hint') }}</p>
    </GModal>

    <table v-if="filteredRules.length > 0" class="rule-table">
      <thead>
        <tr>
          <th>{{ t('authz.api.priority') }}</th>
          <th>{{ t('authz.api.name') }}</th>
          <th>{{ t('authz.api.source') }}</th>
          <th>{{ t('authz.api.method') }}</th>
          <th>{{ t('authz.api.expression') }}</th>
          <th>{{ t('authz.api.enabled') }}</th>
          <th>{{ t('authz.api.remark') }}</th>
          <th>{{ t('authz.dedup.storage') }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(rule, index) in filteredRules"
          :key="rule.id ?? index"
          :class="{ selected: selected === rule }"
          @click="selectRule(rule)"
        >
          <td>{{ rule.priority ?? 0 }}</td>
          <td>{{ rule.name || '-' }}</td>
          <td>{{ t('authz.api.sources.' + rule.source) }}</td>
          <td>{{ t('authz.api.methods.' + rule.method) }}</td>
          <td class="expr-cell">{{ rule.expression }}</td>
          <td>
            <GSwitch
              :model-value="rule.enabled ?? false"
              size="small"
              @update:model-value="toggleEnabled(rule, $event)"
              @click.stop
            />
          </td>
          <td class="remark-cell">{{ rule.remark }}</td>
          <td>{{ rule.global ? t('authz.api.storageGlobal') : t('authz.api.storageProject') }}</td>
          <td class="action-cell">
            <GButton variant="icon" size="xs" @click.stop="editRule(rule)">
              {{ t('authz.api.edit') }}
            </GButton>
            <GButton variant="icon" size="xs" class="delete-btn" @click.stop="pendingDelete = rule">
              {{ t('authz.rule.delete') }}
            </GButton>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty-area">
      <GEmpty :description="t('authz.api.empty')">
        <template #actions>
          <GEmptyAction :icon="DdPlus" :label="t('authz.api.add')" @click="addRule" />
          <GEmptyAction :icon="DdUpload" :label="t('authz.api.import')" @click="importFile" />
        </template>
      </GEmpty>
    </div>

    <GModal
      v-if="editing !== null"
      :model-value="true"
      :title="editing.id === undefined ? t('authz.api.add') : t('authz.api.edit')"
      size="large"
      compact-header
      @update:model-value="editing = null"
    >
      <AuthzApiRuleEditor v-model:rule="editing" />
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
      :content="t('authz.api.deleteConfirm', { name: pendingDelete?.name ?? '' })"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingDelete = null"
      @confirm="confirmDelete"
    />

    <GConfirm
      v-model="reextractOpen"
      :title="t('authz.api.reextract')"
      :content="t('authz.api.reextractConfirm')"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @confirm="reextract"
    />

    <AuthzImportModeDialog v-model="importModeOpen" @select="confirmImport" />

    <GModal
      v-if="testOpen"
      :model-value="true"
      :title="t('authz.api.testTitle')"
      :width="900"
      :height="640"
      draggable
      resizable
      maximizable
      @update:model-value="testOpen = false"
    >
      <AuthzApiTestPanel :rule="testRule" />
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDownload, DdFlask, DdInfo, DdPlus, DdRefresh, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import AuthzApiRuleEditor from '@/components/authz/AuthzApiRuleEditor.vue'
import AuthzApiTestPanel from '@/components/authz/AuthzApiTestPanel.vue'
import AuthzImportModeDialog from '@/components/authz/AuthzImportModeDialog.vue'
import { exportYamlFile, messageOf, readYamlFile } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import type { AuthzApiRule } from '@/services/api'
import { authzExtStore } from '@/stores/authzExt'
import { authzViewStore } from '@/stores/authzView'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const rules = authzExtStore.apiRules
const keyword = ref('')
const helpOpen = ref(false)
const editing = ref<AuthzApiRule | null>(null)

const filteredRules = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return rules.value
  return rules.value.filter((rule) =>
    `${rule.name ?? ''} ${rule.source} ${rule.method} ${rule.expression} ${rule.remark}`
      .toLowerCase()
      .includes(key)
  )
})
const pendingDelete = ref<AuthzApiRule | null>(null)
const selected = computed<AuthzApiRule | null>(() => {
  const key = authzViewStore.selectedApiRuleKey.value
  if (!key) return null
  return rules.value.find((rule) => apiRuleKey(rule) === key) ?? null
})
const reextractOpen = ref(false)
const testOpen = ref(false)
const importModeOpen = ref(false)
const pendingImport = ref('')
const importing = ref(false)
const exporting = ref(false)

const testRule = computed(() => selected.value ?? rules.value[0] ?? null)

function apiRuleKey(rule: AuthzApiRule): string {
  return rule.id !== undefined
    ? `id:${rule.id}`
    : `${rule.source}|${rule.method}|${rule.expression}|${rule.name ?? ''}`
}

function selectRule(rule: AuthzApiRule): void {
  authzViewStore.selectedApiRuleKey.value = apiRuleKey(rule)
}

function addRule(): void {
  const nextPriority = Math.max(0, ...rules.value.map((rule) => rule.priority ?? 0)) + 1
  editing.value = {
    name: '',
    source: 'URL_PATH',
    method: 'REGEX',
    expression: '',
    enabled: true,
    priority: Math.min(999, nextPriority),
    remark: '',
    global: false
  }
}

function editRule(rule: AuthzApiRule): void {
  selectRule(rule)
  editing.value = JSON.parse(JSON.stringify(rule)) as AuthzApiRule
}

async function toggleEnabled(rule: AuthzApiRule, enabled: boolean): Promise<void> {
  await authzExtStore.saveApiRule({ ...rule, enabled })
}

async function saveEditing(): Promise<void> {
  const rule = editing.value
  if (!rule) return
  await authzExtStore.saveApiRule(rule)
  editing.value = null
}

async function confirmDelete(): Promise<void> {
  const rule = pendingDelete.value
  pendingDelete.value = null
  if (!rule || rule.id === undefined) return
  await authzExtStore.deleteApiRule(rule.id)
}

async function reextract(): Promise<void> {
  try {
    const count = await apiService.authzReextractTargets()
    success(t('authz.api.reextractDone', { count }))
  } catch (cause) {
    toastError(messageOf(cause))
  }
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const done = await exportYamlFile(() => apiService.authzExportApiRulesYaml(), 'api_extraction_rules.yaml')
    if (done) success(t('authz.api.exported'))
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
    const outcome = await apiService.authzImportApiRulesYaml(pendingImport.value, mode)
    await authzExtStore.loadApiRules()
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
.api-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.toolbar {
  @apply flex shrink-0 items-center gap-2;
}

.toolbar-actions {
  @apply ml-auto flex items-center gap-2;
}

.search {
  @apply w-[28rem] max-w-full;
}

.empty-area {
  @apply flex flex-1 items-center justify-center;
}

.info-btn {
  @apply flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-blue-500;
}

.help-text {
  @apply text-[11px] leading-relaxed text-gray-600;
}

.rule-table {
  @apply w-full border-collapse text-left text-[11px];
}

.rule-table th {
  @apply whitespace-nowrap border-b border-gray-200 px-2 py-1.5 font-medium text-gray-500;
}

.rule-table td {
  @apply border-b border-gray-50 px-2 py-1;
}

.rule-table tbody tr {
  @apply cursor-pointer;
}

.rule-table tr.selected td {
  @apply bg-blue-50/60;
}

.expr-cell {
  @apply max-w-40 truncate font-mono text-gray-600;
}

.remark-cell {
  @apply max-w-32 truncate text-gray-400;
}

.action-cell {
  @apply whitespace-nowrap;
}

.delete-btn {
  @apply text-gray-400 hover:text-red-500;
}

</style>
