<template>
  <div class="runs-panel">
    <div class="panel-header">
      <span class="panel-title">
        <RiHistoryLine size="14" />
        攻击记录
      </span>
      <div class="panel-actions">
        <span class="count">{{ runs.length }} 次</span>
        <button
          type="button"
          class="icon-btn"
          :disabled="!canClear"
          :title="canClear ? '清空当前目标的攻击记录' : '暂无记录或攻击进行中'"
          @click="showClearConfirm = true"
        >
          <RiDeleteBinLine size="14" />
        </button>
      </div>
    </div>

    <div class="list-wrap">
      <div class="list-header run-grid">
        <div class="cell idx">#</div>
        <div class="cell status">状态</div>
        <div class="cell type">类型</div>
        <div class="cell payload">Payload</div>
        <div class="cell rows">报文</div>
        <div class="cell progress">进度 / 耗时</div>
        <div class="cell actions">操作</div>
      </div>

      <div class="list-body">
        <div
          v-for="run in runs"
          :key="run.attackId"
          class="run-row run-grid"
          :class="{ selected: run.attackId === selectedRunId, running: run.status === 'running' }"
          :title="run.templateText.split('\n')[0]"
          @click="selectRun(run)"
          @dblclick="openRun(run)"
        >
          <div class="cell idx">#{{ run.runNo }}</div>
          <div class="cell status">
            <span class="status-badge" :class="runStatusClass(run.status)">
              {{ runStatusLabel(run.status) }}
            </span>
          </div>
          <div class="cell type">{{ attackTypeLabel(run.attackType) }}</div>
          <div class="cell payload" :title="payloadSummaryLabel(run)">
            {{ payloadSummaryLabel(run) }}
          </div>
          <div class="cell rows">
            {{ run.rowCount }}
            <span
              v-if="run.trimmedCount"
              class="trimmed"
              :title="`已裁剪 ${run.trimmedCount} 条早期报文`"
            >+{{ run.trimmedCount }}</span>
          </div>
          <div class="cell progress">
            <template v-if="run.status === 'running'">
              <span class="progress-text">{{ run.done }}/{{ run.total }}</span>
              <div class="track">
                <div class="fill" :style="{ width: progressPercent(run) + '%' }"></div>
              </div>
            </template>
            <span v-else class="duration">{{ runDurationLabel(run) }}</span>
          </div>
          <div class="cell actions" @click.stop>
            <button type="button" class="icon-btn" title="查看报文" @click="openRun(run)">
              <RiFileList3Line size="14" />
            </button>
            <template v-if="run.attackId === activeAttackId && run.status === 'running'">
              <button
                v-if="!paused"
                type="button"
                class="icon-btn"
                title="暂停"
                @click="emit('pause')"
              >
                <RiPauseLine size="14" />
              </button>
              <button v-else type="button" class="icon-btn" title="继续" @click="emit('resume')">
                <RiPlayLine size="14" />
              </button>
              <button
                type="button"
                class="icon-btn danger"
                title="停止"
                @click="emit('stop')"
              >
                <RiStopLine size="14" />
              </button>
            </template>
            <button
              v-if="run.status !== 'running'"
              type="button"
              class="icon-btn danger"
              title="删除该次记录"
              @click="requestDelete(run)"
            >
              <RiDeleteBinLine size="14" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="!runs.length" class="empty">
        <p>当前目标暂无攻击记录</p>
        <p class="hint">在右侧编辑模板后点击「开始攻击」</p>
      </div>
    </div>

    <GConfirm
      v-model="showClearConfirm"
      title="清空攻击记录"
      :content="`清空当前目标的 ${runs.length} 次攻击记录与报文（仅内存）？`"
      type="warning"
      confirm-text="清空"
      confirm-button-type="danger"
      @confirm="clearRuns"
    />
    <GConfirm
      v-model="showDeleteConfirm"
      title="删除攻击记录"
      :content="deleteContent"
      type="warning"
      confirm-text="删除"
      confirm-button-type="danger"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  RiDeleteBinLine,
  RiFileList3Line,
  RiHistoryLine,
  RiPauseLine,
  RiPlayLine,
  RiStopLine
} from '@remixicon/vue'

import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import { intruderStore } from '@/stores/intruder'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import type { IntruderRun } from '@/stores/intruderRunModel'
import {
  attackTypeLabel,
  payloadSummaryLabel,
  runDurationLabel,
  runStatusClass,
  runStatusLabel
} from './intruderFormat'

const emit = defineEmits<{
  'open-run': [runId: string]
  pause: []
  resume: []
  stop: []
}>()

const selectedTargetId = intruderTargetsStore.selectedTargetId
const selectedRunId = intruderStore.selectedRunId
const activeAttackId = intruderStore.attackId
const paused = intruderStore.paused
const showClearConfirm = ref(false)
const showDeleteConfirm = ref(false)
const pendingDeleteRun = ref<IntruderRun | null>(null)

const runs = computed(() => intruderStore.runsForTarget(selectedTargetId.value))
const canClear = computed(
  () => runs.value.length > 0 && !runs.value.some((run) => run.status === 'running')
)

const deleteContent = computed(() =>
  pendingDeleteRun.value
    ? `删除 #${pendingDeleteRun.value.runNo} 的攻击记录与报文（仅内存）？`
    : '确定删除该次攻击记录？'
)

function progressPercent(run: IntruderRun): number {
  return run.total > 0 ? Math.min(100, Math.round((run.done / run.total) * 100)) : 0
}

function selectRun(run: IntruderRun): void {
  intruderStore.selectRun(run.attackId)
}

function openRun(run: IntruderRun): void {
  intruderStore.selectRun(run.attackId)
  emit('open-run', run.attackId)
}

function clearRuns(): void {
  showClearConfirm.value = false
  if (selectedTargetId.value) intruderStore.clearRunsForTarget(selectedTargetId.value)
}

function requestDelete(run: IntruderRun): void {
  pendingDeleteRun.value = run
  showDeleteConfirm.value = true
}

function confirmDelete(): void {
  showDeleteConfirm.value = false
  const run = pendingDeleteRun.value
  pendingDeleteRun.value = null
  if (run) intruderStore.dropRun(run.attackId)
}
</script>

<style scoped>
.runs-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center justify-between gap-2 px-2 py-1 border-b border-gray-200 bg-gray-50 shrink-0;
}

.panel-title {
  @apply flex items-center gap-1 text-xs font-semibold text-gray-700 shrink-0;
}

.panel-actions {
  @apply flex items-center gap-1.5;
}

.count {
  @apply text-xs text-gray-400 whitespace-nowrap;
}

.icon-btn {
  @apply inline-flex items-center justify-center p-0.5 rounded text-gray-500
         hover:bg-gray-200 hover:text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed;
}

.icon-btn.danger {
  @apply text-red-500 hover:bg-red-50;
}

.list-wrap {
  @apply flex flex-col flex-1 min-h-0;
}

.run-grid {
  display: grid;
  grid-template-columns: 40px 62px 82px minmax(0, 1fr) 58px 116px 104px;
  align-items: center;
  font-size: 12px;
}

.list-header {
  @apply bg-gray-50 text-gray-500 border-b border-gray-200 shrink-0;
  height: 24px;
}

.list-body {
  @apply flex-1 min-h-0 overflow-auto;
}

.run-row {
  @apply border-b border-gray-100 cursor-pointer;
  height: 28px;
}

.run-row:hover {
  @apply bg-blue-50;
}

.run-row.selected {
  @apply bg-blue-100;
}

.run-row.running {
  @apply bg-blue-50/40;
}

.cell {
  @apply px-1 truncate;
}

.idx {
  @apply text-gray-500 font-mono;
}

.status-badge {
  @apply inline-block px-1 py-0.5 rounded text-[10px] leading-none;
}

.payload {
  @apply text-gray-500;
}

.rows {
  @apply text-gray-600;
}

.trimmed {
  @apply text-amber-600 ml-0.5;
}

.progress {
  @apply flex items-center gap-1;
}

.progress-text {
  @apply text-gray-500 font-mono whitespace-nowrap;
}

.track {
  @apply w-12 h-1 bg-gray-200 rounded overflow-hidden;
}

.fill {
  @apply h-full bg-blue-500 transition-all;
}

.duration {
  @apply text-gray-500 font-mono;
}

.actions {
  @apply flex items-center justify-end gap-0.5;
}

.empty {
  @apply flex-1 flex flex-col items-center justify-center gap-1 text-xs text-gray-400 p-4;
}

.empty .hint {
  @apply text-gray-300;
}
</style>
