<template>
  <div class="env-panel">
    <EnvironmentToolbar />

    <div class="env-subtoolbar">
      <GSearchInput
        v-model="query"
        :placeholder="t('environment.panel.searchPlaceholder')"
        size="sm"
        class="search-field"
      />
      <GButton variant="primary" size="sm" class="subtoolbar-btn" @click="addVariable">
        <template #icon><RiAddLine size="14" /></template>
        {{ t('environment.panel.addVariable') }}
      </GButton>
      <div class="subtoolbar-right">
        <GButton variant="action" size="sm" class="subtoolbar-btn" :disabled="importing" @click="importFile">
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('environment.panel.import') }}
        </GButton>
        <GButton variant="action" size="sm" class="subtoolbar-btn" :disabled="exporting" @click="exportFile">
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('environment.panel.export') }}
        </GButton>
        <button
          type="button"
          class="icon-btn"
          :title="t('environment.panel.info')"
          :aria-label="t('environment.panel.info')"
          @click="infoOpen = true"
        >
          <RiInformationLine size="16" />
        </button>
      </div>
    </div>

    <EnvironmentBar
      v-if="config.mode === 'advanced'"
      :environments="config.environments"
      :active-id="activeEnvironmentId"
      :variable-count="currentVariables.length"
      @update:active-id="config.activeEnvironmentId = $event"
      @add="openAddEnvironment"
      @rename="openRenameEnvironment"
      @delete="deleteEnvOpen = true"
    />

    <EnvironmentScopeBar :scopes="config.scopes" @update="updateScope" />

    <div v-if="!loaded && loading" class="panel-loading">
      <GLoading size="small" />
      <span>{{ t('environment.panel.loading') }}</span>
    </div>

    <div v-else class="env-body">
      <div v-if="config.mode === 'advanced' && !activeEnvironment" class="empty-wrap">
        <GEmpty :description="t('environment.panel.emptyAdvanced')" size="large" />
        <p class="empty-hint">{{ t('environment.panel.emptyAdvancedHint') }}</p>
        <div class="empty-actions">
          <GEmptyAction
            :icon="RiAddLine"
            :label="t('environment.panel.addEnvironment')"
            @click="openAddEnvironment"
          />
          <GEmptyAction
            :icon="RiUploadLine"
            :label="t('environment.panel.import')"
            @click="importFile"
          />
        </div>
      </div>
      <EnvironmentVariableTable
        v-else
        :variables="currentVariables"
        :query="query"
        :environment-name="config.mode === 'advanced' ? activeEnvironment?.name : undefined"
        @add="addVariable"
        @import="importFile"
        @edit="openEditVariable"
        @delete="deleteTarget = $event"
        @move="moveVariable"
        @toggle="toggleVariable"
      />
    </div>

    <EnvironmentVariableDialog
      v-model="editorOpen"
      :variable="editingVariable"
      :existing-names="existingNames"
      @save="applyVariableSave"
    />
    <EnvironmentNameDialog
      v-model="nameDialogOpen"
      :mode="nameDialogMode"
      :initial-name="nameDialogMode === 'rename' ? activeEnvironment?.name : ''"
      :existing-names="environmentNames"
      @save="applyEnvironmentName"
    />
    <EnvironmentInfoDialog v-model="infoOpen" />

    <GConfirm
      :model-value="deleteTarget !== null"
      :title="t('environment.panel.deleteTitle')"
      :content="deleteTarget ? t('environment.panel.deleteContent', { name: deleteTarget.name }) : ''"
      type="warning"
      :confirm-text="t('environment.panel.delete')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmDeleteVariable"
      @update:model-value="deleteTarget === null || (deleteTarget = null)"
    />
    <GConfirm
      v-model="deleteEnvOpen"
      :title="t('environment.panel.deleteEnvTitle')"
      :content="t('environment.panel.deleteEnvContent', { name: activeEnvironment?.name ?? '', count: currentVariables.length })"
      type="warning"
      :confirm-text="t('environment.panel.deleteEnvironment')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmDeleteEnvironment"
    />
    <GConfirm
      v-model="importConfirmOpen"
      :title="t('environment.panel.importConfirmTitle')"
      :content="t('environment.panel.importConfirmContent')"
      type="warning"
      :confirm-text="t('environment.panel.importConfirm')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmImport"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiDownloadLine,
  RiInformationLine,
  RiUploadLine
} from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GLoading from '@/components/ui/feedback/GLoading.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import EnvironmentBar from '@/components/environment/EnvironmentBar.vue'
import EnvironmentInfoDialog from '@/components/environment/EnvironmentInfoDialog.vue'
import EnvironmentNameDialog from '@/components/environment/EnvironmentNameDialog.vue'
import EnvironmentScopeBar from '@/components/environment/EnvironmentScopeBar.vue'
import EnvironmentToolbar from '@/components/environment/EnvironmentToolbar.vue'
import EnvironmentVariableDialog from '@/components/environment/EnvironmentVariableDialog.vue'
import EnvironmentVariableTable from '@/components/environment/EnvironmentVariableTable.vue'
import { moveEnvironmentVariable } from '@/components/environment/environmentUtils'
import { useEnvironmentTransfer } from '@/components/environment/useEnvironmentTransfer'
import {
  createEnvEnvironment,
  MAX_ENVIRONMENTS,
  MAX_VARIABLES_PER_LIST,
  type EnvScopeKey,
  type EnvVariable
} from '@/services/api/environmentTypes'
import { useToast } from '@/composables/useToast'
import { environmentStore } from '@/stores/environment'

const { t } = useI18n()
const { warning: toastWarning } = useToast()

const config = environmentStore.config
const loading = environmentStore.loading
const loaded = environmentStore.loaded
const activeEnvironment = environmentStore.activeEnvironment
const currentVariables = environmentStore.currentVariables

const query = ref('')
const infoOpen = ref(false)
const editorOpen = ref(false)
const editingVariable = ref<EnvVariable | null>(null)
const deleteTarget = ref<EnvVariable | null>(null)
const deleteEnvOpen = ref(false)
const nameDialogOpen = ref(false)
const nameDialogMode = ref<'add' | 'rename'>('add')

const activeEnvironmentId = computed(() => config.value.activeEnvironmentId ?? null)
const existingNames = computed(() => currentVariables.value.map((item) => item.name))
const environmentNames = computed(() => config.value.environments.map((env) => env.name))

const { importing, exporting, importConfirmOpen, importFile, confirmImport, exportFile } =
  useEnvironmentTransfer(() =>
    config.value.mode === 'advanced' ? activeEnvironmentId.value ?? null : null
  )

onMounted(() => {
  if (!environmentStore.loaded.value) void environmentStore.load()
})

function variableList(): EnvVariable[] {
  return currentVariables.value
}

function updateScope(key: EnvScopeKey, value: boolean): void {
  config.value.scopes[key] = value
}

function openAddEnvironment(): void {
  if (config.value.environments.length >= MAX_ENVIRONMENTS) {
    toastWarning(t('environment.panel.envMax', { max: MAX_ENVIRONMENTS }))
    return
  }
  nameDialogMode.value = 'add'
  nameDialogOpen.value = true
}

function openRenameEnvironment(): void {
  if (!activeEnvironment.value) return
  nameDialogMode.value = 'rename'
  nameDialogOpen.value = true
}

function applyEnvironmentName(name: string): void {
  if (nameDialogMode.value === 'add') {
    const created = createEnvEnvironment(name)
    config.value.environments.push(created)
    config.value.activeEnvironmentId = created.id
    return
  }
  const current = activeEnvironment.value
  if (current) current.name = name
}

function confirmDeleteEnvironment(): void {
  const current = activeEnvironment.value
  if (!current || config.value.environments.length <= 1) return
  const index = config.value.environments.findIndex((env) => env.id === current.id)
  if (index < 0) return
  config.value.environments.splice(index, 1)
  const fallback = config.value.environments[Math.min(index, config.value.environments.length - 1)]
  config.value.activeEnvironmentId = fallback?.id ?? null
  deleteEnvOpen.value = false
}

function addVariable(): void {
  if (config.value.mode === 'advanced' && !activeEnvironment.value) {
    openAddEnvironment()
    return
  }
  if (variableList().length >= MAX_VARIABLES_PER_LIST) {
    toastWarning(t('environment.panel.varMax', { max: MAX_VARIABLES_PER_LIST }))
    return
  }
  editingVariable.value = null
  editorOpen.value = true
}

function openEditVariable(variable: EnvVariable): void {
  editingVariable.value = variable
  editorOpen.value = true
}

function applyVariableSave(saved: EnvVariable): void {
  const list = variableList()
  const index = list.findIndex((item) => item.id === saved.id)
  if (index >= 0) list.splice(index, 1, saved)
  else list.push(saved)
  editorOpen.value = false
}

function confirmDeleteVariable(): void {
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  const list = variableList()
  const index = list.findIndex((item) => item.id === target.id)
  if (index >= 0) list.splice(index, 1)
}

function moveVariable(id: string, delta: -1 | 1): void {
  moveEnvironmentVariable(variableList(), id, delta)
}

function toggleVariable(id: string, value: boolean): void {
  const target = variableList().find((item) => item.id === id)
  if (target) target.enabled = value
}
</script>

<style scoped>
.env-panel {
  @apply flex h-full min-h-0 w-full flex-col;
  background: rgb(var(--c-page));
}

.env-subtoolbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2;
}

.search-field {
  @apply w-72 max-w-full shrink-0;
}

.subtoolbar-right {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.subtoolbar-btn {
  @apply shrink-0 whitespace-nowrap;
}

.icon-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700;
}

.panel-loading {
  @apply flex flex-1 items-center justify-center gap-2 text-xs text-gray-400;
}

.env-body {
  @apply flex min-h-0 flex-1 flex-col overflow-hidden;
}

.empty-wrap {
  @apply flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 py-10;
}

.empty-hint {
  @apply max-w-md text-center text-xs text-gray-500;
}

.empty-actions {
  @apply mt-2 flex items-center;
}
</style>
