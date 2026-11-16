<template>
  <div class="mock-panel">
    <header class="mock-toolbar">
      <div class="title-area">
        <DdIcon name="dd-mock" size="18" class="title-icon" />
        <div class="title-text">
          <h3 class="title">{{ t('mock.panel.title') }}</h3>
          <p class="subtitle">{{ t('mock.panel.subtitle') }}</p>
        </div>
      </div>

      <label class="global-field">
        <GSwitch
          :model-value="config.enabled"
          size="small"
          @update:model-value="mockStore.setEnabled($event)"
        />
        <span class="global-label">{{ t('mock.panel.global') }}</span>
        <span class="global-state" :class="{ off: !config.enabled }">
          {{ config.enabled ? t('mock.panel.globalOn') : t('mock.panel.globalOff') }}
        </span>
      </label>

      <div class="toolbar-right">
        <span class="count-chip">
          {{ t('mock.panel.count', { count: config.rules.length, max: config.maxRules }) }}
        </span>
        <span class="timeout-chip">{{ t('mock.panel.timeout', { seconds: timeoutSeconds }) }}</span>
        <button
          type="button"
          class="icon-btn"
          :title="t('mock.panel.settings')"
          :aria-label="t('mock.panel.settings')"
          @click="openSettings"
        >
          <RiSettings3Line size="15" />
        </button>
        <span v-if="dirty" class="dirty-note">{{ t('mock.panel.saveHint') }}</span>
        <GButton
          variant="primary"
          size="sm"
          :loading="saving"
          :disabled="!dirty || saving"
          @click="mockStore.save()"
        >
          {{ dirty ? t('mock.panel.save') : t('mock.panel.saved') }}
        </GButton>
      </div>
    </header>

    <div class="mock-subtoolbar">
      <GSearchInput
        v-model="query"
        :placeholder="t('mock.panel.searchPlaceholder')"
        size="sm"
        class="search-field"
      />
      <div class="subtoolbar-actions">
        <GButton variant="primary" size="sm" class="subtoolbar-btn" @click="addRule">
          <template #icon><RiAddLine size="14" /></template>
          {{ t('mock.panel.add') }}
        </GButton>
        <span class="action-divider" aria-hidden="true" />
        <GButton variant="action" size="sm" class="subtoolbar-btn" :disabled="importing" @click="importFile">
          <template #icon><RiUploadLine size="14" /></template>
          {{ t('mock.panel.import') }}
        </GButton>
        <GButton variant="action" size="sm" class="subtoolbar-btn" :disabled="exporting" @click="exportFile">
          <template #icon><RiDownloadLine size="14" /></template>
          {{ t('mock.panel.export') }}
        </GButton>
      </div>
    </div>

    <div v-if="!config.enabled" class="global-off-banner">{{ t('mock.panel.globalOffHint') }}</div>

    <div v-if="!mockStore.loaded.value && mockStore.loading.value" class="panel-loading">
      <GLoading size="small" />
      <span>{{ t('mock.panel.loading') }}</span>
    </div>

    <div v-else ref="containerRef" class="mock-body">
      <div class="list-pane" :style="{ width: leftWidth + '%' }">
        <MockRuleList />
      </div>

      <ResizableSplitter
        direction="horizontal"
        @resize-start="horizontalStart"
        @resize="horizontalResize"
        @resize-end="horizontalEnd"
      />

      <div class="editor-pane" :style="{ width: 100 - leftWidth + '%' }">
        <MockRuleEditor />
      </div>
    </div>

    <GConfirm
      v-model="importConfirmOpen"
      :title="t('mock.importConfirm.title')"
      :content="t('mock.importConfirm.content')"
      type="warning"
      :confirm-text="t('mock.importConfirm.confirm')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmImport"
    />

    <GModal
      v-model="settingsOpen"
      :title="t('mock.settingsDialog.title')"
      size="small"
      :width="440"
      compact
    >
      <div class="settings-body">
        <label class="settings-field">
          <span class="settings-label">{{ t('mock.settingsDialog.scriptTimeout') }}</span>
          <GNumberInput v-model="draftTimeout" size="small" :min="1" :max="120" />
          <small class="settings-hint">{{ t('mock.settingsDialog.scriptTimeoutHint') }}</small>
        </label>
        <label class="settings-field">
          <span class="settings-label">{{ t('mock.settingsDialog.maxRules') }}</span>
          <GNumberInput v-model="draftMaxRules" size="small" :min="1" :max="5000" />
          <small class="settings-hint">{{ t('mock.settingsDialog.maxRulesHint') }}</small>
        </label>
      </div>
      <template #footer>
        <GButton variant="secondary" size="sm" @click="settingsOpen = false">
          {{ t('mock.settingsDialog.cancel') }}
        </GButton>
        <GButton variant="primary" size="sm" @click="applySettings">
          {{ t('mock.settingsDialog.apply') }}
        </GButton>
      </template>
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDownloadLine, RiSettings3Line, RiUploadLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GLoading from '@/components/ui/feedback/GLoading.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GSearchInput from '@/components/ui/form/GSearchInput.vue'
import { DdIcon } from '@/components/ui/icon'
import MockRuleEditor from '@/components/mock/MockRuleEditor.vue'
import MockRuleList from '@/components/mock/MockRuleList.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import { useResizableLayout } from '@/components/layout/composables/useResizableLayout'
import { ipcApiService } from '@/services/api/ipcApiService'
import { useToast } from '@/composables/useToast'
import { mockStore } from '@/stores/mock'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const config = mockStore.config
const query = mockStore.query
const dirty = mockStore.dirty
const saving = mockStore.saving

const timeoutSeconds = computed(() => Math.max(1, Math.round(config.value.scriptTimeoutMs / 1000)))

const containerRef = ref<HTMLElement>()
const {
  leftWidth,
  horizontalStart,
  horizontalResize,
  horizontalEnd
} = useResizableLayout(containerRef, {
  storageKey: 'dingdong_mock_layout',
  defaultLeftWidth: 38,
  minLeftWidth: 24,
  maxLeftWidth: 60
})

const importing = ref(false)
const exporting = ref(false)
const importConfirmOpen = ref(false)
const pendingImport = ref('')
const settingsOpen = ref(false)
const draftTimeout = ref(30)
const draftMaxRules = ref(1000)

onMounted(() => {
  if (!mockStore.loaded.value) void mockStore.load()
})

function addRule(): void {
  if (config.value.rules.length >= config.value.maxRules) {
    toastError(t('mock.toast.ruleLimit', { limit: config.value.maxRules }))
    return
  }
  mockStore.addRule()
}

async function importFile(): Promise<void> {
  importing.value = true
  try {
    const path = await ipcApiService.openFileDialog([{ name: 'JSON', extensions: ['json'] }])
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    pendingImport.value = decodeBase64Text(base64)
    importConfirmOpen.value = true
  } catch (cause) {
    toastError(t('mock.toast.importFailed', { msg: messageOf(cause) }))
  } finally {
    importing.value = false
  }
}

async function confirmImport(): Promise<void> {
  importConfirmOpen.value = false
  if (await mockStore.importJson(pendingImport.value)) {
    success(t('mock.toast.imported'))
  }
  pendingImport.value = ''
}

async function exportFile(): Promise<void> {
  exporting.value = true
  try {
    const path = await ipcApiService.saveBinaryFile(
      new TextEncoder().encode(mockStore.exportJson()),
      {
        defaultPath: 'dingdong-mock-rules.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
      }
    )
    if (path) success(t('mock.toast.exported'))
  } catch (cause) {
    toastError(t('mock.toast.exportFailed', { msg: messageOf(cause) }))
  } finally {
    exporting.value = false
  }
}

function openSettings(): void {
  draftTimeout.value = timeoutSeconds.value
  draftMaxRules.value = config.value.maxRules
  settingsOpen.value = true
}

function applySettings(): void {
  const seconds = Math.max(1, Math.min(120, Math.trunc(Number(draftTimeout.value) || 30)))
  const maxRules = Math.max(
    config.value.rules.length,
    Math.min(5000, Math.trunc(Number(draftMaxRules.value) || 1000))
  )
  config.value.scriptTimeoutMs = seconds * 1000
  config.value.maxRules = maxRules
  settingsOpen.value = false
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
.mock-panel {
  @apply flex h-full min-h-0 w-full flex-col;
  background: #f8f9fa;
}

.mock-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.title-area {
  @apply flex min-w-0 items-center gap-2;
}

.title-icon {
  @apply shrink-0 text-blue-600;
}

.title-text {
  @apply min-w-0;
}

.title {
  @apply text-sm font-semibold leading-5 text-gray-800;
}

.subtitle {
  @apply truncate text-[10px] leading-4 text-gray-400;
}

.global-field {
  @apply flex items-center gap-1.5;
}

.global-label {
  @apply text-xs font-medium text-gray-700;
}

.global-state {
  @apply hidden text-[10px] text-emerald-600 md:inline;
}

.global-state.off {
  @apply text-gray-400;
}

.toolbar-right {
  @apply ml-auto flex flex-wrap items-center gap-2;
}

.count-chip,
.timeout-chip {
  @apply rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}

.icon-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700;
}

.dirty-note {
  @apply text-[10px] text-amber-600;
}

.mock-subtoolbar {
  @apply flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2;
}

.search-field {
  @apply w-72 max-w-full shrink-0;
}

.subtoolbar-actions {
  @apply ml-auto flex flex-wrap items-center gap-1.5;
}

.subtoolbar-btn {
  @apply shrink-0 whitespace-nowrap;
}

.action-divider {
  @apply mx-0.5 h-5 w-px shrink-0 bg-gray-200;
}

.global-off-banner {
  @apply shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1 text-[11px] text-amber-700;
}

.panel-loading {
  @apply flex flex-1 items-center justify-center gap-2 text-xs text-gray-400;
}

.mock-body {
  @apply flex min-h-0 flex-1;
}

.list-pane {
  @apply flex min-h-0 flex-col overflow-hidden;
  min-width: 260px;
}

.editor-pane {
  @apply min-h-0 flex-1 overflow-hidden;
  min-width: 320px;
}

.settings-body {
  @apply flex flex-col gap-4 px-4 py-3;
}

.settings-field {
  @apply flex flex-col gap-1;
}

.settings-label {
  @apply text-xs font-medium text-gray-700;
}

.settings-hint {
  @apply text-[10px] leading-4 text-gray-400;
}
</style>
