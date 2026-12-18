<template>
  <div class="pipeline-toolbar">
    <div class="toolbar-left">
      <div class="switch-row">
        <span class="toolbar-label">{{ t('pipeline.toolbar.enable') }}</span>
        <GSwitch v-model="config.enabled" size="small" />
      </div>
      <div class="scope-switch">
        <button
          v-for="option in scopeOptions"
          :key="option.value"
          type="button"
          class="scope-btn"
          :class="{ 'scope-btn--active': scope === option.value }"
          @click="pipelineStore.setScope(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
      <GButton variant="primary" size="sm" @click="emit('new-graph')">
        {{ t('pipeline.toolbar.newGraph') }}
      </GButton>
      <GButton variant="action" size="sm" :disabled="!selectedGraph" @click="emit('test-run')">
        <template #icon><RiFlaskLine size="14" /></template>
        {{ t('pipeline.toolbar.testRun') }}
      </GButton>
      <GButton variant="toolbar" size="sm" @click="emit('scripts')">
        {{ t('pipeline.toolbar.scripts') }}
      </GButton>
      <GButton variant="toolbar" size="sm" @click="runValidate">
        {{ t('pipeline.toolbar.validate') }}
      </GButton>
      <span class="toolbar-divider" aria-hidden="true" />
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="!canUndo"
        :title="t('pipeline.toolbar.undo')"
        :aria-label="t('pipeline.toolbar.undo')"
        @click="pipelineStore.undo()"
      >
        <template #icon><RiArrowGoBackLine size="14" /></template>
      </GButton>
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="!canRedo"
        :title="t('pipeline.toolbar.redo')"
        :aria-label="t('pipeline.toolbar.redo')"
        @click="pipelineStore.redo()"
      >
        <template #icon><RiArrowGoForwardLine size="14" /></template>
      </GButton>
    </div>
    <div class="toolbar-right">
      <span v-if="dirty" class="dirty-hint">{{ t('pipeline.toolbar.dirty') }}</span>
      <GButton
        variant="toolbar"
        size="sm"
        :title="t('pipeline.toolbar.importHint')"
        @click="emit('import')"
      >
        <template #icon><RiUploadLine size="14" /></template>
        {{ t('pipeline.toolbar.import') }}
      </GButton>
      <GButton
        variant="toolbar"
        size="sm"
        :title="t('pipeline.toolbar.exportHint')"
        @click="emit('export')"
      >
        <template #icon><RiDownloadLine size="14" /></template>
        {{ t('pipeline.toolbar.export') }}
      </GButton>
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="!projectOverride"
        @click="pipelineStore.clearProject()"
      >
        {{ t('pipeline.toolbar.clearProject') }}
      </GButton>
      <GButton
        variant="primary"
        size="sm"
        :loading="saving"
        :disabled="!dirty"
        @click="pipelineStore.save()"
      >
        {{ t('pipeline.toolbar.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiDownloadLine,
  RiFlaskLine,
  RiUploadLine
} from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import { pipelineStore } from '@/stores/pipeline'
import { toast } from '@/composables/useToast'

const emit = defineEmits<{
  'new-graph': []
  'test-run': []
  scripts: []
  import: []
  export: []
}>()

const { t } = useI18n()
const config = pipelineStore.config
const scope = pipelineStore.scope
const dirty = pipelineStore.dirty
const saving = pipelineStore.saving
const projectOverride = pipelineStore.projectOverride
const selectedGraph = pipelineStore.selectedGraph
const canUndo = pipelineStore.canUndo
const canRedo = pipelineStore.canRedo

const scopeOptions = computed(() => [
  { value: 'user' as const, label: t('pipeline.toolbar.scopeUser') },
  { value: 'project' as const, label: t('pipeline.toolbar.scopeProject') }
])

async function runValidate(): Promise<void> {
  const error = await pipelineStore.validate()
  if (error) {
    toast.error(error)
  } else {
    toast.success(t('pipeline.toolbar.validate') + ' ✓')
  }
}
</script>

<style scoped>
.pipeline-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 8px 12px;
  background: rgb(var(--c-white));
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  flex-shrink: 0;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.toolbar-label {
  font-size: 12px;
}

.switch-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.scope-switch {
  display: flex;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  overflow: hidden;
}

.scope-btn {
  padding: 3px 10px;
  font-size: 12px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: rgb(var(--c-gray-700));
}

.scope-btn--active {
  background: rgb(var(--c-blue-600));
  color: #fff;
}

.toolbar-divider {
  width: 1px;
  height: 18px;
  background: rgb(var(--c-gray-200));
}

.dirty-hint {
  font-size: 12px;
  color: rgb(var(--c-amber-700));
}
</style>
