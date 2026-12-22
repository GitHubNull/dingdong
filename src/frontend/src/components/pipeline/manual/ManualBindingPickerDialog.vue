<!-- 手动绑定加密图选择弹窗：新建绑定重放（new）或更换已有条目的加密图（change） -->
<template>
  <GModal
    :model-value="pipelineManual.bindingDialog.open"
    size="large"
    compact-header
    :z-index="10000"
    :title="dialogTitle"
    @update:model-value="onModelValue"
  >
    <div class="manual-bind-dialog">
      <p class="manual-bind-desc">{{ t('pipeline.manual.binding.desc') }}</p>

      <div v-if="catalog.dirty.value" class="manual-draft-warning">
        <span>{{ t('pipeline.manual.dirtyWarning') }}</span>
        <GButton
          variant="toolbar"
          size="xs"
          :loading="catalog.savingDraft.value"
          @click="saveDraft"
        >
          {{ t('pipeline.manual.saveDraft') }}
        </GButton>
      </div>
      <p v-if="projectShadowHint" class="manual-run-note manual-run-note--warn">
        {{ t('pipeline.manual.projectShadowHint') }}
      </p>

      <div class="manual-run-toolbar">
        <GInput v-model="query" size="sm" clearable :placeholder="t('pipeline.manual.searchPlaceholder')" />
        <span class="manual-scope-badge">{{ scopeLabel }}</span>
      </div>

      <div class="manual-run-list scrollbar-thin" role="listbox">
        <div v-if="catalog.loading.value" class="manual-run-state">
          {{ t('pipeline.manual.loading') }}
        </div>
        <div v-else-if="catalog.error.value" class="manual-run-state manual-run-state--error">
          {{ t('pipeline.manual.loadFailed', { message: catalog.error.value }) }}
        </div>
        <template v-else>
          <button
            v-for="graph in graphs"
            :key="graph.id"
            type="button"
            class="manual-graph-item"
            :class="{ 'manual-graph-item--selected': selectedGraphId === graph.id }"
            role="option"
            :aria-selected="selectedGraphId === graph.id"
            @click="selectedGraphId = graph.id"
          >
            <span class="manual-graph-dot" />
            <span class="manual-graph-name">{{ graph.name || graph.id }}</span>
            <span v-if="graph.id === currentEncryptGraphId" class="manual-graph-current">
              {{ t('pipeline.manual.binding.current') }}
            </span>
            <span class="manual-graph-dir">{{ t(`pipeline.direction.${graph.direction}`) }}</span>
          </button>
          <div v-if="graphs.length === 0" class="manual-run-state">
            {{ t('pipeline.manual.binding.empty') }}
          </div>
        </template>
      </div>

      <p class="manual-run-note">{{ t('pipeline.manual.binding.note') }}</p>
      <div v-if="errorMessage" class="manual-run-error" role="alert">{{ errorMessage }}</div>
    </div>

    <template #footer>
      <GButton variant="toolbar" size="sm" @click="close">{{ t('common.cancel') }}</GButton>
      <GButton
        variant="primary"
        size="sm"
        :disabled="!selectedGraphId || catalog.loading.value"
        @click="confirm"
      >
        {{ t('pipeline.manual.binding.confirm') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { pipelineManual } from '@/stores/pipelineManual'
import { appendPreparedRepeaterRequests } from '@/stores/repeaterInbox'
import { buildBoundRepeaterRequest, eligibleManualGraphs } from './manualPipelineUtils'
import { useManualGraphCatalog } from './useManualGraphCatalog'

const { t } = useI18n()

const dialog = pipelineManual.bindingDialog
const open = computed(() => dialog.open)
const mode = computed(() => dialog.mode)
const catalog = useManualGraphCatalog(() => open.value)

const query = ref('')
const selectedGraphId = ref('')
const errorMessage = ref('')

const requestGraphs = computed(() => eligibleManualGraphs(catalog.effective.value, 'request'))
const graphs = computed(() => eligibleManualGraphs(catalog.effective.value, 'request', query.value))
const dialogTitle = computed(() =>
  mode.value === 'change'
    ? t('pipeline.manual.binding.titleChange')
    : t('pipeline.manual.binding.titleNew')
)
const scopeLabel = computed(() => t(`pipeline.manual.scope.${catalog.sourceOf()}`))
const projectShadowHint = computed(() => catalog.projectShadowsDraft())
const currentEncryptGraphId = computed(() => dialog.currentEncryptGraphId)

watch(
  open,
  (visible) => {
    if (!visible) return
    query.value = ''
    errorMessage.value = ''
    // new 模式必须由用户显式选定，不预选；change 模式预选当前加密图方便对比。
    selectedGraphId.value =
      dialog.mode === 'change' ? (dialog.currentEncryptGraphId ?? '') : ''
  },
  { immediate: true }
)

watch(requestGraphs, (list) => {
  if (selectedGraphId.value && !list.some((graph) => graph.id === selectedGraphId.value)) {
    selectedGraphId.value = ''
  }
})

async function saveDraft(): Promise<void> {
  await catalog.saveDraft()
}

function confirm(): void {
  const graph = requestGraphs.value.find((item) => item.id === selectedGraphId.value)
  if (!graph) return
  errorMessage.value = ''
  try {
    if (dialog.mode === 'change') {
      dialog.onPick?.(graph)
    } else {
      const source = dialog.sourceRequest
      const result = dialog.result
      if (!source || !result) throw new Error('缺少手动处理结果，无法构造绑定重放条目')
      const bound = buildBoundRepeaterRequest(source, result, {
        encryptGraphId: graph.id,
        encryptGraphName: graph.name || graph.id,
        decryptGraphId: dialog.decryptGraphId,
        decryptGraphName: dialog.decryptGraphName,
        sourceRequestId: source.id
      })
      appendPreparedRepeaterRequests([bound])
      toast.success(t('pipeline.manual.binding.sent', { name: graph.name || graph.id }))
    }
    pipelineManual.closeBindingDialog()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
  }
}

function close(): void {
  pipelineManual.closeBindingDialog()
}

function onModelValue(value: boolean): void {
  if (!value) close()
}
</script>

<style scoped>
.manual-bind-dialog {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.manual-bind-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: rgb(var(--c-gray-700));
}

.manual-draft-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid rgb(var(--c-amber-200));
  border-radius: 6px;
  background: rgb(var(--c-amber-50));
  font-size: 12px;
  color: rgb(var(--c-amber-800, 146 64 14));
}

.manual-run-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.manual-run-toolbar :deep(.g-input-wrapper) {
  flex: 1;
  min-width: 0;
}

.manual-scope-badge {
  flex: none;
  padding: 1px 8px;
  border-radius: 8px;
  border: 1px solid rgb(var(--c-gray-200));
  background: rgb(var(--c-gray-50, 249 250 251));
  font-size: 11px;
  color: rgb(var(--c-gray-600));
}

.manual-run-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 180px;
  max-height: 300px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
}

.manual-graph-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  font-size: 12px;
  color: rgb(var(--c-gray-800));
  text-align: left;
  cursor: pointer;
}

.manual-graph-item:hover {
  background: rgb(var(--c-gray-100));
}

.manual-graph-item--selected {
  border-color: rgb(var(--c-purple-300, 196 181 253));
  background: rgb(var(--c-purple-50, 245 243 255));
}

.manual-graph-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #7c3aed;
  flex: none;
}

.manual-graph-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.manual-graph-current {
  flex: none;
  padding: 0 6px;
  border-radius: 8px;
  background: rgb(var(--c-purple-100, 237 233 254));
  color: rgb(var(--c-purple-700, 109 40 217));
  font-size: 10px;
  line-height: 1.5;
}

.manual-graph-dir {
  flex: none;
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.manual-run-state {
  padding: 22px 8px;
  text-align: center;
  font-size: 12px;
  color: rgb(var(--c-gray-500));
}

.manual-run-state--error {
  color: rgb(var(--c-red-600));
}

.manual-run-note {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: rgb(var(--c-gray-500));
}

.manual-run-note--warn {
  color: rgb(var(--c-amber-700));
}

.manual-run-error {
  padding: 6px 10px;
  border: 1px solid rgb(var(--c-red-200, 254 202 202));
  border-radius: 6px;
  background: rgb(var(--c-red-50, 254 242 242));
  font-size: 12px;
  color: rgb(var(--c-red-700, 185 28 28));
  word-break: break-word;
}
</style>
