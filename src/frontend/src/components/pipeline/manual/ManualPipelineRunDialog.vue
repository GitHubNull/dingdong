<!-- 手动流水线执行弹窗：拉取最新生效配置，选一张启用的 manual 图对请求/响应执行 -->
<template>
  <GModal
    :model-value="pipelineManual.runDialog.open"
    size="large"
    compact-header
    :z-index="10000"
    :title="t('pipeline.manual.run.title')"
    @update:model-value="onModelValue"
  >
    <div v-if="request" class="manual-run-dialog">
      <div class="manual-run-summary">
        <span class="manual-run-summary__method">{{ summary.method || '---' }}</span>
        <span class="manual-run-summary__url" :title="summary.url">{{ summary.url }}</span>
        <span v-if="summary.statusCode" class="manual-run-summary__status">{{ summary.statusCode }}</span>
      </div>
      <p class="manual-run-hint">{{ t('pipeline.manual.run.inputHint') }}</p>

      <div class="manual-run-side" role="tablist">
        <button
          type="button"
          role="tab"
          class="manual-side-btn"
          :class="{ 'manual-side-btn--active': side === 'request' }"
          :aria-selected="side === 'request'"
          @click="side = 'request'"
        >
          {{ t('pipeline.manual.run.sideRequest') }}
        </button>
        <button
          type="button"
          role="tab"
          class="manual-side-btn"
          :class="{ 'manual-side-btn--active': side === 'response' }"
          :aria-selected="side === 'response'"
          :disabled="!responseAvailable"
          :title="responseAvailable ? '' : t('pipeline.manual.run.noResponseHint')"
          @click="side = 'response'"
        >
          {{ t('pipeline.manual.run.sideResponse') }}
        </button>
      </div>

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
            <span class="manual-graph-dir">{{ t(`pipeline.direction.${graph.direction}`) }}</span>
          </button>
          <div v-if="graphs.length === 0" class="manual-run-state">
            {{ t('pipeline.manual.run.empty') }}
          </div>
        </template>
      </div>

      <p class="manual-run-note">{{ t('pipeline.manual.globalSwitchHint') }}</p>
      <p class="manual-run-note">{{ t('pipeline.manual.trustHint') }}</p>
      <div v-if="errorMessage" class="manual-run-error" role="alert">{{ errorMessage }}</div>
    </div>

    <template #footer>
      <GButton variant="toolbar" size="sm" @click="close">{{ t('common.cancel') }}</GButton>
      <GButton
        variant="primary"
        size="sm"
        :disabled="!selectedGraphId || busy || catalog.loading.value"
        :loading="busy"
        @click="execute"
      >
        {{ t('pipeline.manual.run.execute') }}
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
import { apiService, type PipelineManualSide, type RequestItem } from '@/services/api'
import { pipelineManual } from '@/stores/pipelineManual'
import { eligibleManualGraphs } from './manualPipelineUtils'
import { useManualGraphCatalog } from './useManualGraphCatalog'

const { t } = useI18n()

const request = computed(() => pipelineManual.runDialog.request)
const open = computed(() => pipelineManual.runDialog.open)
const catalog = useManualGraphCatalog(() => open.value)

const side = ref<PipelineManualSide>('request')
const query = ref('')
const selectedGraphId = ref('')
const responseAvailable = ref(false)
const busy = ref(false)
const errorMessage = ref('')
const detailInfo = ref<RequestItem | null>(null)
let detailToken = 0

const summary = computed<RequestItem>(() => detailInfo.value ?? request.value ?? ({} as RequestItem))
const sideGraphs = computed(() => eligibleManualGraphs(catalog.effective.value, side.value))
const graphs = computed(() => eligibleManualGraphs(catalog.effective.value, side.value, query.value))
const scopeLabel = computed(() => t(`pipeline.manual.scope.${catalog.sourceOf()}`))
const projectShadowHint = computed(() => catalog.projectShadowsDraft())

watch(sideGraphs, (list) => {
  if (selectedGraphId.value && !list.some((graph) => graph.id === selectedGraphId.value)) {
    selectedGraphId.value = ''
  }
})

watch(
  () => pipelineManual.runDialog.open,
  (visible) => {
    if (!visible) return
    const row = request.value
    side.value = pipelineManual.runDialog.side
    query.value = ''
    selectedGraphId.value = ''
    busy.value = false
    errorMessage.value = ''
    detailInfo.value = null
    responseAvailable.value = Boolean(row?.hasResponse || (row?.statusCode ?? 0) > 0)
    if (side.value === 'response' && !responseAvailable.value) side.value = 'request'
    if (!row) return
    const token = ++detailToken
    // 弹窗自己拉详情做摘要与响应可用性判断；执行仍以 DB 持久化快照为准。
    void apiService
      .getRequestDetail(row.id)
      .then((detail) => {
        if (token !== detailToken || !pipelineManual.runDialog.open) return
        if (!detail) return
        detailInfo.value = { ...row, ...detail }
        responseAvailable.value = Boolean(
          detail.hasResponse || (detail.statusCode ?? 0) > 0 || detail.responseBody
        )
      })
      .catch(() => undefined)
  },
  { immediate: true }
)

async function saveDraft(): Promise<void> {
  await catalog.saveDraft()
}

async function execute(): Promise<void> {
  const graph = sideGraphs.value.find((item) => item.id === selectedGraphId.value)
  const row = summary.value
  if (!graph || !row || busy.value) return
  busy.value = true
  errorMessage.value = ''
  try {
    const result = await pipelineManual.runManual(
      { requestId: row.id, side: side.value, graphId: graph.id },
      { graphId: graph.id, graphName: graph.name || graph.id }
    )
    if (!result.ok) {
      errorMessage.value = result.error
        ? t('pipeline.manual.run.failedNode', { error: result.error })
        : t('pipeline.manual.run.failedGeneric')
      return
    }
    pipelineManual.closeRunDialog()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    errorMessage.value = t('pipeline.manual.run.failedIpc', { message })
  } finally {
    busy.value = false
  }
}

function close(): void {
  pipelineManual.closeRunDialog()
}

function onModelValue(value: boolean): void {
  if (!value) close()
}
</script>

<style scoped src="./ManualPipelineRunDialog.styles.css"></style>
