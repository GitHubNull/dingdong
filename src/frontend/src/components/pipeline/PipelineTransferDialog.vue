<template>
  <GModal
    :model-value="visible"
    size="medium"
    :title="tab === 'export' ? t('pipeline.transfer.exportTitle') : t('pipeline.transfer.importTitle')"
    @update:model-value="visible = $event"
  >
    <div class="transfer-panel">
      <template v-if="tab === 'export'">
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.transfer.exportKind') }}</span>
          <div class="option-cards">
            <button
              type="button"
              class="option-card"
              :class="{
                'option-card--active': exportKind === 'graph',
                'option-card--disabled': !selectedGraph
              }"
              :disabled="!selectedGraph"
              @click="exportKind = 'graph'"
            >
              <span class="option-title">{{ t('pipeline.transfer.exportGraph') }}</span>
              <span class="option-hint">{{ selectedGraph?.name || t('pipeline.transfer.noGraph') }}</span>
            </button>
            <button
              type="button"
              class="option-card"
              :class="{ 'option-card--active': exportKind === 'config' }"
              @click="exportKind = 'config'"
            >
              <span class="option-title">{{ t('pipeline.transfer.exportConfig') }}</span>
              <span class="option-hint">{{ t('pipeline.transfer.exportConfigHint') }}</span>
            </button>
          </div>
        </div>
        <GAlert type="warning" :title="t('pipeline.transfer.plaintextWarning')" />
        <p class="transfer-hint">{{ t('pipeline.transfer.exportHint') }}</p>
        <div class="transfer-actions">
          <GButton variant="toolbar" size="sm" @click="visible = false">
            {{ t('pipeline.transfer.cancel') }}
          </GButton>
          <GButton
            variant="primary"
            size="sm"
            :loading="busy"
            :disabled="exportKind === 'graph' && !selectedGraph"
            @click="confirmExport"
          >
            <template #icon><DdDownload size="14" /></template>
            {{ t('pipeline.transfer.confirmExport') }}
          </GButton>
        </div>
      </template>
      <template v-else>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.transfer.sourceLabel') }}</span>
          <div class="file-row">
            <GButton variant="action" size="sm" @click="pickFile">
              <template #icon><DdFolderOpen size="14" /></template>
              {{ t('pipeline.transfer.chooseFile') }}
            </GButton>
            <span class="file-name" :title="importFileName">
              {{ importFileName || t('pipeline.transfer.noFile') }}
            </span>
          </div>
        </div>
        <template v-if="detectedKind">
          <div class="detect-row">
            <span class="badge">
              {{
                detectedKind === 'graph'
                  ? t('pipeline.transfer.detectedGraph')
                  : t('pipeline.transfer.detectedConfig')
              }}
            </span>
          </div>
          <div v-if="detectedKind === 'config'" class="form-field">
            <span class="field-label">{{ t('pipeline.transfer.importMode') }}</span>
            <div class="option-cards">
              <button
                type="button"
                class="option-card"
                :class="{ 'option-card--active': importMode === 'merge' }"
                @click="importMode = 'merge'"
              >
                <span class="option-title">{{ t('pipeline.transfer.modeMerge') }}</span>
                <span class="option-hint">{{ t('pipeline.transfer.modeMergeHint') }}</span>
              </button>
              <button
                type="button"
                class="option-card"
                :class="{ 'option-card--active': importMode === 'replace' }"
                @click="importMode = 'replace'"
              >
                <span class="option-title">{{ t('pipeline.transfer.modeReplace') }}</span>
                <span class="option-hint">{{ t('pipeline.transfer.modeReplaceHint') }}</span>
              </button>
            </div>
          </div>
          <GAlert
            v-if="detectedKind === 'config' && importMode === 'replace'"
            type="error"
            :title="t('pipeline.transfer.replaceWarning')"
          />
        </template>
        <GAlert type="warning" :title="t('pipeline.transfer.plaintextWarning')" />
        <p class="transfer-hint">{{ t('pipeline.transfer.draftHint') }}</p>
        <div class="transfer-actions">
          <GButton variant="toolbar" size="sm" @click="visible = false">
            {{ t('pipeline.transfer.cancel') }}
          </GButton>
          <GButton
            variant="primary"
            size="sm"
            :loading="busy"
            :disabled="!detectedKind || !importYaml"
            @click="confirmImport"
          >
            <template #icon><DdUpload size="14" /></template>
            {{ t('pipeline.transfer.confirmImport') }}
          </GButton>
        </div>
      </template>
    </div>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdDownload, DdFolderOpen, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GAlert from 'dingdong-ui/components/feedback/GAlert.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { pipelineStore } from '@/stores/pipeline'
import { usePipelineTransfer } from './usePipelineTransfer'

const { t } = useI18n()
const selectedGraph = pipelineStore.selectedGraph

const {
  visible,
  tab,
  exportKind,
  importMode,
  importYaml,
  importFileName,
  detectedKind,
  busy,
  openExport,
  openImport,
  pickFile,
  confirmExport,
  confirmImport
} = usePipelineTransfer()

defineExpose({ openExport, openImport })
</script>

<style scoped>
.transfer-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 2px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  color: rgb(var(--c-gray-700));
}

.option-cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.option-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 9px 10px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  background: rgb(var(--c-white));
  text-align: left;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.option-card:hover {
  border-color: rgb(var(--c-gray-300));
}

.option-card--active {
  border-color: rgb(var(--c-blue-500, 59 130 246));
  background: rgb(var(--c-blue-50, 239 246 255));
}

.option-card--disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.option-title {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--c-gray-900));
}

.option-hint {
  font-size: 11px;
  line-height: 1.4;
  color: rgb(var(--c-gray-500));
  word-break: break-word;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.file-name {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: rgb(var(--c-gray-700));
  font-family: var(--font-mono);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.detect-row {
  display: flex;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 4px;
  font-size: 11px;
  background: rgb(var(--c-blue-100, 219 234 254));
  color: rgb(var(--c-blue-700, 29 78 216));
}

.transfer-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: rgb(var(--c-gray-500));
}

.transfer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
</style>
