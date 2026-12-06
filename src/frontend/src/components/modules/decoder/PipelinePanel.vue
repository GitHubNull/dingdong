<!--
  转换链栏：步骤卡片可视化、添加步骤（按类别分组）、智能识别
-->
<template>
  <div class="pipeline-panel">
    <div class="panel-header">
      <div class="header-side">
        <span class="panel-title">{{ t('decoder.pipeline.title') }}</span>
        <span v-if="decoderStore.steps.value.length" class="panel-stats">
          {{ t('decoder.pipeline.steps', { count: decoderStore.steps.value.length }) }}
        </span>
      </div>
      <button
        type="button"
        class="smart-btn"
        :title="t('decoder.pipeline.detectTitle')"
        :disabled="!canRun"
        @click="onSmart"
      >
        <RiFlashlightLine size="14" />
        <span>{{ t('decoder.pipeline.detect') }}</span>
      </button>
      <div class="header-side header-right">
        <button
          type="button"
          class="icon-btn"
          :title="t('decoder.pipeline.clearTitle')"
          :aria-label="t('decoder.pipeline.clearAria')"
          :disabled="decoderStore.steps.value.length === 0"
          @click="decoderStore.clearSteps()"
        >
          <RiCloseLine size="14" />
        </button>
      </div>
    </div>

    <div class="step-list">
      <div v-if="decoderStore.steps.value.length === 0" class="empty-hint">
        <GEmpty size="small">
          <template #description>
            <p>{{ t('decoder.pipeline.emptyHint') }}</p>
            <p class="empty-sub">{{ t('decoder.pipeline.emptySub') }}</p>
          </template>
        </GEmpty>
      </div>

      <div
        v-for="(stepId, index) in decoderStore.steps.value"
        :key="`${index}-${stepId}`"
        class="step-card"
      >
        <div class="step-head">
          <span class="step-index">{{ index + 1 }}</span>
          <span class="cat-chip" :class="categoryOf(stepId)">{{ categoryLabelOf(stepId) }}</span>
          <span class="step-label">{{ labelOf(stepId) }}</span>
          <div class="step-btns">
            <button type="button" class="mini-btn" :title="t('decoder.pipeline.moveUp')" :aria-label="t('decoder.pipeline.moveUp')"
                    :disabled="index === 0" @click="decoderStore.moveStep(index, -1)">
              <RiArrowUpLine size="12" />
            </button>
            <button type="button" class="mini-btn" :title="t('decoder.pipeline.moveDown')" :aria-label="t('decoder.pipeline.moveDown')"
                    :disabled="index === decoderStore.steps.value.length - 1"
                    @click="decoderStore.moveStep(index, 1)">
              <RiArrowDownLine size="12" />
            </button>
            <button type="button" class="mini-btn danger" :title="t('decoder.pipeline.remove')" :aria-label="t('decoder.pipeline.remove')"
                    @click="decoderStore.removeStep(index)">
              <RiCloseLine size="12" />
            </button>
          </div>
        </div>
        <div class="step-result" :class="{ error: isError(index) }">
          <template v-if="resultOf(index) === null">
            <span class="result-muted">{{ t('decoder.pipeline.blocked') }}</span>
          </template>
          <template v-else-if="!resultOf(index)!.ok">
            <RiErrorWarningLine size="12" />
            <span class="result-error">{{ errorOf(index) }}</span>
          </template>
          <template v-else>
            <span class="kind-badge" :class="kindOf(index)">{{ kindLabelOf(index) }}</span>
            <span class="result-preview">{{ previewOf(index) }}</span>
          </template>
        </div>
      </div>
    </div>

    <div class="panel-footer">
      <div class="footer-side"></div>
      <GDropdown placement="top-start">
        <template #trigger>
          <button type="button" class="add-btn" :disabled="!canRun">
            <RiAddLine size="14" />
            <span>{{ t('decoder.pipeline.addStep') }}</span>
          </button>
        </template>
        <div class="step-menu">
          <template v-for="group in groupedSteps" :key="group.category">
            <div class="menu-group-title">{{ group.label }}</div>
            <GDropdownItem
              v-for="step in group.steps"
              :key="step.id"
              @click="decoderStore.addStep(step.id)"
            >
              {{ step.label }}
            </GDropdownItem>
          </template>
        </div>
      </GDropdown>
      <div class="footer-side footer-right">
        <button
          type="button"
          class="history-btn"
          :class="{ active: historyActive }"
          :title="historyActive ? t('decoder.module.historyHide') : t('decoder.module.historyShow')"
          @click="emit('toggleHistory')"
        >
          <RiHistoryLine size="14" />
          <span>{{ t('decoder.module.history') }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import {
  RiFlashlightLine, RiCloseLine, RiAddLine, RiArrowUpLine, RiArrowDownLine,
  RiErrorWarningLine, RiHistoryLine
} from '@remixicon/vue'
import GDropdown from '@/components/ui/feedback/GDropdown.vue'
import GDropdownItem from '@/components/ui/feedback/GDropdownItem.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'

const { t } = useI18n()
import { decoderStore } from '@/stores/decoder'
import { codecSteps, getStep, stepLabel, categoryLabel, dataPreview, type CodecCategory } from '@/utils/codec'
import { useToast } from '@/composables/useToast'

const { success: toastSuccess, warning: toastWarning } = useToast()

withDefaults(defineProps<{ historyActive?: boolean }>(), { historyActive: false })
const emit = defineEmits<{ toggleHistory: [] }>()

const canRun = computed(() => decoderStore.parsedInput.value.ok)

const groupedSteps = computed(() => {
  const order: CodecCategory[] = ['encode', 'decode', 'hash', 'parse']
  return order.map(category => ({
    category,
    label: categoryLabel(category),
    steps: codecSteps.filter(step => step.category === category)
  }))
})

function labelOf(id: string): string {
  const step = getStep(id)
  return step ? stepLabel(step) : id
}

function categoryOf(id: string): string {
  return getStep(id)?.category ?? 'parse'
}

function categoryLabelOf(id: string): string {
  const cat = getStep(id)?.category
  return cat ? categoryLabel(cat) : '?'
}

function resultOf(index: number) {
  return decoderStore.stepResults.value[index] ?? null
}

function isError(index: number): boolean {
  const r = resultOf(index)
  return r !== null && !r.ok
}

function errorOf(index: number): string {
  const r = resultOf(index)
  return r && !r.ok ? r.error : ''
}

function kindOf(index: number): string {
  const r = resultOf(index)
  return r && r.ok ? r.data.kind : 'text'
}

function kindLabelOf(index: number): string {
  return kindOf(index) === 'bytes' ? t('decoder.pipeline.kindBytes') : t('decoder.pipeline.kindText')
}

function previewOf(index: number): string {
  const r = resultOf(index)
  if (!r || !r.ok) return ''
  const text = dataPreview(r.data, 120)
  return text || t('decoder.pipeline.empty')
}

function onSmart(): void {
  const detected = decoderStore.applySmart()
  if (detected.length === 0) {
    toastWarning(t('decoder.pipeline.detectNone'))
  } else {
    toastSuccess(t('decoder.pipeline.detected', { count: detected.length }))
  }
}
</script>

<style scoped>
.pipeline-panel {
  @apply flex flex-col h-full min-h-0;
}

.panel-header {
  @apply flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-white;
}

.header-side {
  @apply flex flex-1 items-center gap-2 min-w-0;
}

.header-right {
  @apply justify-end;
}

.panel-title {
  @apply text-xs font-semibold text-gray-700;
}

.panel-stats {
  @apply text-xs text-gray-400;
}

.smart-btn {
  @apply flex items-center gap-1 px-2 py-0.5 text-xs text-on-accent bg-blue-600 rounded
         hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed;
}

.icon-btn {
  @apply flex h-6 w-6 items-center justify-center text-gray-500 border border-transparent rounded
         hover:text-gray-800 hover:bg-gray-100 transition-colors
         disabled:opacity-40 disabled:cursor-not-allowed;
}

.step-list {
  @apply flex-1 min-h-0 overflow-y-auto p-2 space-y-2;
}

.empty-hint {
  @apply flex flex-col items-center justify-center gap-1 pt-16 text-gray-400 text-xs;
}

.empty-hint p {
  @apply m-0;
}

.empty-sub {
  @apply text-gray-300;
}

.step-card {
  @apply bg-white border border-gray-200 rounded-lg;
}

.step-head {
  @apply flex items-center gap-1.5 px-2 py-1.5 border-b border-gray-100;
}

.step-index {
  @apply flex h-4 w-4 items-center justify-center text-[10px] font-semibold text-gray-500 bg-gray-100 rounded-full;
}

.cat-chip {
  @apply px-1.5 py-0.5 text-[10px] font-medium rounded;
}

.cat-chip.encode {
  @apply text-sky-700 bg-sky-50;
}

.cat-chip.decode {
  @apply text-emerald-700 bg-emerald-50;
}

.cat-chip.hash {
  @apply text-amber-700 bg-amber-50;
}

.cat-chip.parse {
  @apply text-violet-700 bg-violet-50;
}

.step-label {
  @apply text-xs font-medium text-gray-800 truncate;
}

.step-btns {
  @apply flex items-center gap-0.5 ml-auto;
}

.mini-btn {
  @apply flex h-5 w-5 items-center justify-center text-gray-400 rounded
         hover:text-gray-700 hover:bg-gray-100 transition-colors
         disabled:opacity-30 disabled:cursor-not-allowed;
}

.mini-btn.danger:hover {
  @apply text-red-600 bg-red-50;
}

.step-result {
  @apply flex items-center gap-1.5 px-2 py-1.5 text-xs text-gray-600;
}

.step-result.error {
  @apply text-red-700;
}

.result-muted {
  @apply text-gray-300;
}

.result-error {
  @apply break-all;
}

.kind-badge {
  @apply flex-none px-1.5 py-0.5 text-[10px] font-medium rounded bg-gray-100 text-gray-600;
}

.kind-badge.bytes {
  @apply bg-amber-50 text-amber-700;
}

.result-preview {
  @apply truncate font-mono text-[11px] text-gray-500;
}

.panel-footer {
  @apply flex items-center gap-2 px-2 py-2 border-t border-gray-200 bg-white;
}

.footer-side {
  @apply flex flex-1 items-center min-w-0;
}

.footer-right {
  @apply justify-end;
}

.add-btn {
  @apply flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-600
         border border-dashed border-blue-300 rounded-lg bg-blue-50/50
         hover:bg-blue-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed;
}

.history-btn {
  @apply flex items-center gap-1 px-2 py-1 text-xs text-gray-600 border border-gray-200 rounded
         hover:text-gray-900 hover:bg-gray-50 transition-colors;
}

.history-btn.active {
  @apply text-blue-600 bg-blue-50 border-blue-200;
}

.step-menu {
  @apply max-h-80 overflow-y-auto;
}

.menu-group-title {
  @apply sticky top-0 px-4 py-1 text-[10px] font-semibold text-gray-400 bg-gray-50;
}
</style>
