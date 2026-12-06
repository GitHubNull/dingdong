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
      <select v-model="query.group" class="filter-select" :aria-label="t('session.list.groupAll')">
        <option value="">{{ t('session.list.groupAll') }}</option>
        <option v-for="group in groups" :key="group" :value="group">{{ group }}</option>
      </select>
      <select v-model="query.status" class="filter-select" :aria-label="t('session.list.statusAll')">
        <option value="all">{{ t('session.list.statusAll') }}</option>
        <option value="enabled">{{ t('session.list.statusEnabled') }}</option>
        <option value="disabled">{{ t('session.list.statusDisabled') }}</option>
        <option value="active">{{ t('session.list.statusActive') }}</option>
      </select>

      <div class="toolbar-actions">
        <GButton variant="primary" size="sm" @click="addSession">
          <template #icon><RiAddLine size="14" /></template>
          {{ t('session.list.add') }}
        </GButton>
        <GButton variant="action" size="sm" @click="parseOpen = true">
          <template #icon><RiFileTextLine size="14" /></template>
          {{ t('session.list.parse') }}
        </GButton>
        <GButton variant="action" size="sm" @click="updateOpen = true">
          <template #icon><RiRefreshLine size="14" /></template>
          {{ t('session.list.update') }}
        </GButton>
        <span class="action-divider" aria-hidden="true" />
        <GButton variant="action" size="sm" :disabled="importing" @click="importFile">
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('session.list.import') }}
        </GButton>
        <GButton variant="action" size="sm" :disabled="exporting" @click="exportConfirmOpen = true">
          <template #icon><RiDownloadLine size="14" /></template>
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
import {
  RiAddLine,
  RiDownloadLine,
  RiFileTextLine,
  RiRefreshLine,
  RiUploadLine
} from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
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
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const config = sessionStore.config
const scope = sessionStore.scope

const query = reactive<SessionSearchQuery>({ ...DEFAULT_SESSION_SEARCH })
const selectedId = ref<string | null>(null)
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
const filtered = computed(() => filterSessions(config.value.sessions, query))
const regexInvalid = computed(() => query.regex && !isValidRegex(query.keyword))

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
      defaultPath: 'dingdong-sessions.yaml',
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
  @apply h-7 shrink-0 rounded border border-gray-300 bg-white px-1.5 text-xs text-gray-600;
}

.toolbar-actions {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.action-divider {
  @apply mx-0.5 h-5 w-px shrink-0 bg-gray-200;
}

.regex-warning {
  @apply shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1 text-[11px] text-amber-700;
}
</style>
