<template>
  <div class="rule-panel">
    <div class="panel-head">
      <div class="head-actions">
        <GSearchInput
          v-model="keyword"
          :placeholder="t('authz.rule.search')"
          size="sm"
          class="head-search"
        />
        <GButton variant="secondary" size="sm" @click="addRule">
          {{ t('authz.rule.add') }}
        </GButton>
      </div>
      <div class="head-tail">
        <GButton variant="secondary" size="sm" :disabled="importing" @click="importFile">
          {{ t('authz.rule.import') }}
        </GButton>
        <GButton variant="secondary" size="sm" :disabled="exporting" @click="exportFile">
          {{ t('authz.rule.export') }}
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
      <p class="help-text">{{ t('authz.rule.activeHint') }}</p>
    </GModal>

    <table v-if="filteredRules.length > 0" class="rule-table">
      <thead>
        <tr>
          <th>{{ t('authz.rule.active') }}</th>
          <th>{{ t('authz.rule.enabled') }}</th>
          <th>{{ t('authz.rule.persistent') }}</th>
          <th>{{ t('authz.rule.name') }}</th>
          <th>{{ t('authz.rule.conditions') }}</th>
          <th>{{ t('authz.rule.successColor') }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="rule in filteredRules" :key="rule.id" :class="{ inactive: !rule.enabled }">
          <td>
            <input
              type="radio"
              name="authz-active-rule"
              :checked="rule.active"
              @change="setActive(rule)"
            />
          </td>
          <td>
            <GSwitch
              :model-value="rule.enabled ?? false"
              size="small"
              @update:model-value="toggleEnabled(rule, $event)"
            />
          </td>
          <td>
            <GSwitch
              :model-value="rule.persistent ?? false"
              size="small"
              @update:model-value="togglePersistent(rule, $event)"
            />
          </td>
          <td>{{ rule.name }}</td>
          <td class="condition-cell">{{ conditionSummary(rule) }}</td>
          <td>
            <span
              class="color-dot"
              :style="{ backgroundColor: rule.successColor || '#ff0000' }"
              :title="rule.successNote || ''"
            ></span>
          </td>
          <td class="action-cell">
            <GButton variant="icon" size="xs" @click="editRule(rule)">
              {{ t('authz.rule.edit') }}
            </GButton>
            <GButton variant="icon" size="xs" class="delete-btn" @click="askDelete(rule)">
              {{ t('authz.rule.delete') }}
            </GButton>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty-area">
      <GEmpty :description="t('authz.run.empty')">
        <template #actions>
          <button class="empty-action" @click="addRule">
            <RiAddLine size="26" />
            <span>{{ t('authz.rule.add') }}</span>
          </button>
          <button class="empty-action" @click="importFile">
            <RiUploadLine size="26" />
            <span>{{ t('authz.rule.import') }}</span>
          </button>
        </template>
      </GEmpty>
    </div>

    <GModal
      v-if="editing !== null"
      :model-value="true"
      :title="t('authz.rule.add')"
      size="large"
      @update:model-value="editing = null"
    >
      <AuthzRuleEditor v-model="editing" />
      <template #footer>
        <GButton variant="secondary" size="sm" @click="editing = null">
          {{ t('authz.rule.cancel') }}
        </GButton>
        <GButton variant="primary" size="sm" :disabled="!editing.name" @click="saveEditing">
          {{ t('authz.rule.save') }}
        </GButton>
      </template>
    </GModal>

    <GConfirm
      :model-value="pendingDelete !== null"
      :title="t('authz.rule.delete')"
      :content="t('authz.rule.deleteConfirm', { name: pendingDelete?.name ?? '' })"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingDelete = null"
      @confirm="confirmDelete"
    />

    <!-- 导入方式选择（合并/替换/取消） -->
    <GModal
      :model-value="importYaml !== null"
      :title="t('authz.importMode.title')"
      size="small"
      @update:model-value="importYaml = null"
    >
      <div class="import-body">
        <GButton variant="secondary" size="sm" @click="confirmImport('merge')">
          {{ t('authz.importMode.merge') }}
        </GButton>
        <GButton variant="danger" size="sm" @click="confirmImport('replace')">
          {{ t('authz.importMode.replace') }}
        </GButton>
      </div>
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiInformationLine, RiUploadLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import AuthzRuleEditor from '@/components/authz/AuthzRuleEditor.vue'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { authzStore } from '@/stores/authz'
import type { AuthzRule } from '@/services/api'

const { t } = useI18n()
const { success, error: toastError } = useToast()
const rules = authzStore.rules
const keyword = ref('')
const helpOpen = ref(false)
const editing = ref<AuthzRule | null>(null)

const filteredRules = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return rules.value
  return rules.value.filter((rule) => {
    const expressions = rule.conditions.map((condition) => condition.expression).join(' ')
    return `${rule.name} ${rule.remark ?? ''} ${expressions}`.toLowerCase().includes(key)
  })
})
const pendingDelete = ref<AuthzRule | null>(null)
const importing = ref(false)
const exporting = ref(false)
const importYaml = ref<string | null>(null)

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function conditionSummary(rule: AuthzRule): string {
  const count = rule.conditions.filter((condition) => condition.enabled).length
  return t('authz.rule.conditionCount', { count })
}

function addRule(): void {
  editing.value = {
    name: '',
    enabled: true,
    active: false,
    persistent: false,
    successColor: '#ff0000',
    successNote: '',
    failureColor: '#90ee90',
    failureNote: '',
    remark: '',
    conditions: []
  }
}

function editRule(rule: AuthzRule): void {
  editing.value = JSON.parse(JSON.stringify(rule)) as AuthzRule
}

async function saveEditing(): Promise<void> {
  const rule = editing.value
  if (!rule) return
  await authzStore.saveRule(rule)
  editing.value = null
}

async function setActive(rule: AuthzRule): Promise<void> {
  await authzStore.saveRule({ ...rule, active: true })
}

async function toggleEnabled(rule: AuthzRule, enabled: boolean): Promise<void> {
  await authzStore.saveRule({ ...rule, enabled })
}

async function togglePersistent(rule: AuthzRule, persistent: boolean): Promise<void> {
  await authzStore.saveRule({ ...rule, persistent })
}

function askDelete(rule: AuthzRule): void {
  pendingDelete.value = rule
}

async function confirmDelete(): Promise<void> {
  const rule = pendingDelete.value
  pendingDelete.value = null
  if (!rule || rule.id === undefined) return
  await authzStore.deleteRule(rule.id)
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const yaml = await apiService.authzExportRulesYaml()
    const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(yaml), {
      defaultPath: 'judgment_rules.yml',
      filters: [{ name: 'YAML', extensions: ['yml', 'yaml'] }]
    })
    if (path) success(t('authz.rule.exported'))
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    exporting.value = false
  }
}

async function importFile(): Promise<void> {
  importing.value = true
  try {
    const path = await ipcApiService.openFileDialog([{ name: 'YAML', extensions: ['yml', 'yaml'] }])
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    importYaml.value = decodeBase64Text(base64)
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    importing.value = false
  }
}

async function confirmImport(mode: 'merge' | 'replace'): Promise<void> {
  const yaml = importYaml.value
  importYaml.value = null
  if (!yaml) return
  try {
    const result = await apiService.authzImportRulesYaml(yaml, mode)
    await authzStore.loadRules()
    success(t('authz.importMode.done', { imported: result.imported, skipped: result.skipped }))
  } catch (cause) {
    toastError(messageOf(cause))
  }
}
</script>

<style scoped>
.rule-panel {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.panel-head {
  @apply flex items-center gap-1.5;
}

.head-actions {
  @apply flex items-center gap-2;
}

.head-search {
  @apply w-96 max-w-full;
}

.head-tail {
  @apply ml-auto flex items-center gap-2;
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

.rule-table tr.inactive td {
  @apply text-gray-400;
}

.condition-cell {
  @apply max-w-64 truncate text-gray-400;
}

.color-dot {
  @apply inline-block h-3 w-3 rounded-full border border-gray-200;
}

.action-cell {
  @apply whitespace-nowrap;
}

.delete-btn {
  @apply text-gray-400 hover:text-red-500;
}

.empty-area {
  @apply flex flex-1 items-center justify-center;
}

.empty-action {
  @apply mx-1 flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-500 hover:border-blue-400 hover:text-blue-500;
}

.import-body {
  @apply flex items-center justify-center gap-3 py-2;
}
</style>
