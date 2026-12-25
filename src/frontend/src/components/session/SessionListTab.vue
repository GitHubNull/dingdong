<template>
  <div class="session-list">
    <div class="list-toolbar">
      <GSearchInput
        v-model="query.keyword"
        :placeholder="t('session.list.searchPlaceholder')"
        size="sm"
        class="search-field"
      />
      <button
        type="button"
        class="regex-toggle"
        :class="{ active: query.regex }"
        :title="t('session.list.regexToggle')"
        :aria-pressed="query.regex"
        @click="query.regex = !query.regex"
      >
        .*
      </button>
      <GSelect
        class="filter-select"
        :model-value="query.group"
        :options="groupOptions"
        :aria-label="t('session.list.groupAll')"
        @update:model-value="query.group = String($event)"
      />
      <GSelect
        class="filter-select"
        :model-value="query.status"
        :options="statusOptions"
        :aria-label="t('session.list.statusAll')"
        @update:model-value="setStatusFilter"
      />
      <GButton variant="primary" size="sm" @click="addSession">
        <template #icon><DdPlus size="14" /></template>
        {{ t('session.list.add') }}
      </GButton>
      <GButton variant="action" size="sm" @click="parseOpen = true">
        <template #icon><DdFileText size="14" /></template>
        {{ t('session.list.parse') }}
      </GButton>
      <GButton variant="action" size="sm" @click="updateOpen = true">
        <template #icon><DdRefresh size="14" /></template>
        {{ t('session.list.update') }}
      </GButton>

      <div class="toolbar-actions">
        <GButton variant="action" size="sm" :disabled="importing" @click="importFile">
          <template #icon><DdUpload size="14" /></template>
          {{ t('session.list.import') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting" @click="exportConfirmOpen = true">
          <template #icon><DdDownload size="14" /></template>
          {{ t('session.list.export') }}
        </GButton>
      </div>
    </div>

    <p v-if="regexInvalid" class="regex-warning">{{ t('session.list.regexInvalid') }}</p>

    <SessionTable
      :sessions="filtered"
      :selected-id="selectedId"
      @select="selectedId = $event"
      @edit="editSession"
      @delete="deleteTarget = $event"
      @activate="activate"
      @toggle="toggleEnabled"
      @add="addSession"
      @import="importFile"
    />

    <SessionEditorDialog v-model="editorOpen" :session="editingSession" @save="applyEditorSave" />
    <SessionParseDialog v-model="parseOpen" />
    <SessionUpdateDialog v-model="updateOpen" :session-id="selectedId" />

    <GConfirm
      :model-value="deleteTarget !== null"
      :title="t('session.list.deleteTitle')"
      :content="deleteTarget ? t('session.list.deleteContent', { name: deleteTarget.name }) : ''"
      type="warning"
      :confirm-text="t('session.list.delete')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmDelete"
      @update:model-value="deleteTarget === null || (deleteTarget = null)"
    />

    <GConfirm
      v-model="exportConfirmOpen"
      :title="t('session.list.export')"
      :content="t('session.list.exportSensitive')"
      type="warning"
      :confirm-text="t('session.list.export')"
      :cancel-text="t('common.cancel')"
      @confirm="exportFile"
    />

    <GConfirm
      v-model="importConfirmOpen"
      :title="t('session.list.importConfirmTitle')"
      :content="t('session.list.importConfirmContent')"
      type="warning"
      :confirm-text="t('session.list.import')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmImport"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDownload, DdFileText, DdPlus, DdRefresh, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import SessionEditorDialog from '@/components/session/SessionEditorDialog.vue'
import SessionParseDialog from '@/components/session/SessionParseDialog.vue'
import SessionTable from '@/components/session/SessionTable.vue'
import SessionUpdateDialog from '@/components/session/SessionUpdateDialog.vue'
import {
  collectGroups,
  DEFAULT_SESSION_SEARCH,
  filterSessions,
  isValidRegex,
  type SessionSearchQuery
} from '@/components/session/sessionSearch'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { UserSession } from '@/services/api/sessionTypes'
import { useToast } from '@/composables/useToast'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { sessionStore } from '@/stores/session'
import { sessionViewStore } from '@/stores/sessionView'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const config = sessionStore.config
const scope = sessionStore.scope

const query = reactive<SessionSearchQuery>({ ...DEFAULT_SESSION_SEARCH })
const selectedId = sessionViewStore.selectedSessionId
const editorOpen = ref(false)
const editingSession = ref<UserSession | null>(null)
const parseOpen = ref(false)
const updateOpen = ref(false)
const deleteTarget = ref<UserSession | null>(null)
const exportConfirmOpen = ref(false)
const importConfirmOpen = ref(false)
const pendingImport = ref('')
const importing = ref(false)
const exporting = ref(false)

const groups = computed(() => collectGroups(config.value.sessions))
const groupOptions = computed(() => [
  { value: '', label: t('session.list.groupAll') },
  ...groups.value.map(group => ({ value: group, label: group }))
])
const statusOptions = computed(() => [
  { value: 'all', label: t('session.list.statusAll') },
  { value: 'enabled', label: t('session.list.statusEnabled') },
  { value: 'disabled', label: t('session.list.statusDisabled') },
  { value: 'active', label: t('session.list.statusActive') }
])
const filtered = computed(() => filterSessions(config.value.sessions, query))
const regexInvalid = computed(() => query.regex && !isValidRegex(query.keyword))

function setStatusFilter(value: string | number): void {
  query.status = value as SessionSearchQuery['status']
}

function addSession(): void {
  editingSession.value = null
  editorOpen.value = true
}

function editSession(item: UserSession): void {
  selectedId.value = item.id
  editingSession.value = item
  editorOpen.value = true
}

function applyEditorSave(draft: UserSession): void {
  const index = config.value.sessions.findIndex((item) => item.id === draft.id)
  if (index >= 0) config.value.sessions[index] = draft
  else config.value.sessions.push(draft)
  selectedId.value = draft.id
  editorOpen.value = false
}

function confirmDelete(): void {
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  const index = config.value.sessions.findIndex((item) => item.id === target.id)
  if (index >= 0) config.value.sessions.splice(index, 1)
  if (selectedId.value === target.id) selectedId.value = null
}

function activate(item: UserSession): void {
  sessionStore.setActive(item.id)
}

function toggleEnabled(item: UserSession, value: boolean): void {
  item.enabled = value
  if (!value && item.active) item.active = false
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const yaml = await sessionStore.exportYaml()
    const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(yaml), {
      defaultPath: buildTimestampedFileName('dingdong-sessions', 'yaml'),
      filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
    })
    if (path) success(t('session.list.exported'))
  } catch (cause) {
    toastError(t('session.list.exportFailed', { message: messageOf(cause) }))
  } finally {
    exporting.value = false
  }
}

async function importFile(): Promise<void> {
  importing.value = true
  try {
    const path = await ipcApiService.openFileDialog([{ name: 'YAML', extensions: ['yaml', 'yml'] }])
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    pendingImport.value = decodeBase64Text(base64)
    importConfirmOpen.value = true
  } catch (cause) {
    toastError(t('session.list.importFailed', { message: messageOf(cause) }))
  } finally {
    importing.value = false
  }
}

async function confirmImport(): Promise<void> {
  importConfirmOpen.value = false
  try {
    const outcome = await sessionStore.importYaml(pendingImport.value, scope.value)
    success(t('session.list.imported', { count: outcome.imported }))
    if (outcome.skipped > 0) {
      toastError(t('session.list.importSkipped', { count: outcome.skipped }))
    }
  } catch (cause) {
    toastError(t('session.list.importFailed', { message: messageOf(cause) }))
  } finally {
    pendingImport.value = ''
  }
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.session-list {
  @apply flex h-full min-h-0 w-full flex-col;
}

.list-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2;
}

.search-field {
  @apply w-72 max-w-full shrink-0;
}

.regex-toggle {
  @apply h-7 shrink-0 rounded border border-gray-300 px-1.5 font-mono text-xs text-gray-500 hover:bg-gray-50;
}

.regex-toggle.active {
  @apply border-blue-300 bg-blue-50 text-blue-600;
}

.filter-select {
  @apply shrink-0;
}

.filter-select :deep(.g-select) {
  @apply h-7 items-center rounded border border-gray-300 bg-white text-xs text-gray-600;
  padding: 0 1.5rem 0 0.375rem;
}

.filter-select :deep(.g-select__arrow) {
  right: 0.25rem;
}

.toolbar-actions {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.regex-warning {
  @apply shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1 text-[11px] text-amber-700;
}
</style>
