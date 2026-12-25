<!--
  报文比较：实时对比结果区（词/行双栏或统一视图，字节 hex + 差异区间表）
-->
<template>
  <div class="result-panel">
    <div v-if="warnings.length" class="result-warnings">
      <span v-for="(w, i) in warnings" :key="i" class="warning-chip">{{ w }}</span>
    </div>

    <div v-if="!result" class="result-empty">
      <GEmpty :description="t('comparer.emptyResult')" />
    </div>

    <template v-else>
      <div class="result-stats">
        <span v-if="statAdded !== null" class="stat-add">+{{ statAdded }} {{ t('comparer.stats.added') }}</span>
        <span v-if="statRemoved !== null" class="stat-del">-{{ statRemoved }} {{ t('comparer.stats.removed') }}</span>
        <span v-if="statModified !== null" class="stat-mod">{{ statModified }} {{ t('comparer.stats.modified') }}</span>
        <span class="stat-sim">{{ t('comparer.stats.similarity') }} {{ result.data.similarity.toFixed(1) }}%</span>
        <div v-if="result.kind === 'lines'" class="view-toggle">
          <button type="button" class="view-btn" :class="{ active: viewMode === 'split' }" @click="viewMode = 'split'">
            {{ t('comparer.view.split') }}
          </button>
          <button type="button" class="view-btn" :class="{ active: viewMode === 'unified' }" @click="viewMode = 'unified'">
            {{ t('comparer.view.unified') }}
          </button>
        </div>
      </div>

      <div v-if="result.kind !== 'bytes'" class="result-text">
        <template v-if="result.kind === 'words' || viewMode === 'split'">
          <div class="text-pane">
            <div class="pane-title">{{ t('comparer.pane.a') }} · {{ labelA }}</div>
            <div class="pane-body">
              <span v-for="(f, i) in fragsA" :key="i" :class="fragClass(f.cls)">{{ f.text }}</span>
            </div>
          </div>
          <div class="text-pane">
            <div class="pane-title">{{ t('comparer.pane.b') }} · {{ labelB }}</div>
            <div class="pane-body">
              <span v-for="(f, i) in fragsB" :key="i" :class="fragClass(f.cls)">{{ f.text }}</span>
            </div>
          </div>
        </template>
        <div v-else class="text-pane unified">
          <div class="pane-body">
            <div v-for="(row, i) in unifiedRows" :key="i" :class="fragClass(row.cls)">
              <span class="unified-sign">{{ row.sign }}</span>{{ row.text }}
            </div>
          </div>
        </div>
      </div>

      <div v-else class="result-bytes">
        <div class="byte-panes">
          <ByteHexView :title="`${t('comparer.pane.a')} · ${labelA}`" :bytes="windowA.bytes" :base-offset="windowA.base" :ranges="windowA.ranges" :focus-offset="focusA" />
          <ByteHexView :title="`${t('comparer.pane.b')} · ${labelB}`" :bytes="windowB.bytes" :base-offset="windowB.base" :ranges="windowB.ranges" :focus-offset="focusB" />
        </div>
        <div class="byte-ranges">
          <div class="ranges-title">{{ t('comparer.ranges.title') }}</div>
          <div class="ranges-body">
            <button v-for="(r, i) in rangeRows" :key="i" type="button" class="range-row" @click="focusRange(r)">
              <span class="range-side" :class="r.side === 'A' ? 'text-red-600' : 'text-green-600'">{{ r.side }}</span>
              <span class="font-mono">{{ t('comparer.ranges.offset') }} {{ r.start }}</span>
              <span class="font-mono">{{ t('comparer.ranges.length') }} {{ r.end - r.start }}</span>
            </button>
            <GEmpty v-if="!rangeRows.length" size="small" :description="t('comparer.ranges.none')" />
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { comparerStore } from '@/stores/comparer'
import type { ByteRange, ByteDiffResult } from '@/utils/compare/byteDiff'
import type { DiffRow } from '@/utils/compare/lcs'
import type { WordToken } from '@/utils/compare/wordDiff'
import ByteHexView from './ByteHexView.vue'

const { t } = useI18n()

const BYTE_WINDOW = 4096

interface Frag {
  text: string
  cls: 'eq' | 'del' | 'add'
}

interface ByteWindow {
  bytes: Uint8Array
  base: number
  ranges: ByteRange[]
  windowed: boolean
}

const result = computed(() => comparerStore.compareResult.value)
const labelA = computed(() => comparerStore.activeLeft.value?.label ?? '')
const labelB = computed(() => comparerStore.activeRight.value?.label ?? '')

const viewMode = ref<'split' | 'unified'>('split')
const focusA = ref(-1)
const focusB = ref(-1)

const statAdded = computed(() => statField('added'))
const statRemoved = computed(() => statField('removed'))
const statModified = computed(() => statField('modified'))

function statField(field: 'added' | 'removed' | 'modified'): number | null {
  const r = result.value
  if (!r) return null
  if (field === 'modified') return r.kind === 'lines' ? r.data.modified : null
  if (r.kind === 'bytes') return null
  return r.data[field]
}

function textRows(): DiffRow<unknown>[] {
  const r = result.value
  return r && r.kind !== 'bytes' ? (r.data.rows as DiffRow<unknown>[]) : []
}

function textOf(token: unknown): string {
  if (typeof token === 'string') return token
  return (token as WordToken)?.text ?? ''
}

function sideFrags(side: 'a' | 'b'): Frag[] {
  const frags: Frag[] = []
  // 行级 rows 的行内容不含换行符（split 语义），渲染时补回
  const suffix = result.value?.kind === 'lines' ? '\n' : ''
  const push = (text: string, cls: Frag['cls']) => {
    const last = frags[frags.length - 1]
    if (last && last.cls === cls) last.text += text
    else frags.push({ text, cls })
  }
  for (const row of textRows()) {
    if (row.type === 'equal') push(textOf(side === 'a' ? row.a : row.b) + suffix, 'eq')
    else if (row.type === 'removed') {
      if (side === 'a') push(textOf(row.a) + suffix, 'del')
    } else if (side === 'b') {
      push(textOf(row.b) + suffix, 'add')
    }
  }
  return frags
}

const fragsA = computed(() => sideFrags('a'))
const fragsB = computed(() => sideFrags('b'))

const unifiedRows = computed(() =>
  textRows().map(row => ({
    sign: row.type === 'equal' ? ' ' : row.type === 'removed' ? '-' : '+',
    cls: row.type === 'equal' ? ('eq' as const) : row.type === 'removed' ? ('del' as const) : ('add' as const),
    text: textOf(row.type === 'added' ? row.b : row.a),
  }))
)

function fragClass(cls: Frag['cls']) {
  if (cls === 'del') return 'frag-del'
  if (cls === 'add') return 'frag-add'
  return 'frag-eq'
}

const byteResult = computed(() => (result.value?.kind === 'bytes' ? (result.value.data as ByteDiffResult) : null))

function buildWindow(data: Uint8Array | null, ranges: ByteRange[]): ByteWindow {
  if (!data) return { bytes: new Uint8Array(0), base: 0, ranges: [], windowed: false }
  if (data.length <= BYTE_WINDOW * 2) return { bytes: data, base: 0, ranges, windowed: false }
  if (!ranges.length) {
    return { bytes: data.subarray(0, BYTE_WINDOW * 2), base: 0, ranges: [], windowed: true }
  }
  let min = Infinity
  let max = 0
  for (const r of ranges) {
    min = Math.min(min, r.start)
    max = Math.max(max, r.end)
  }
  const start = Math.max(0, min - BYTE_WINDOW)
  const end = Math.min(data.length, max + BYTE_WINDOW)
  const shifted = ranges
    .filter(r => r.end > start && r.start < end)
    .map(r => ({ start: Math.max(r.start, start) - start, end: Math.min(r.end, end) - start }))
  return { bytes: data.subarray(start, end), base: start, ranges: shifted, windowed: true }
}

const windowA = computed(() => buildWindow(comparerStore.activeLeft.value?.bytes ?? null, byteResult.value?.changedA ?? []))
const windowB = computed(() => buildWindow(comparerStore.activeRight.value?.bytes ?? null, byteResult.value?.changedB ?? []))

const rangeRows = computed(() => {
  const r = byteResult.value
  if (!r) return []
  const merged = [
    ...r.changedA.map(x => ({ ...x, side: 'A' as const })),
    ...r.changedB.map(x => ({ ...x, side: 'B' as const })),
  ]
  return merged.sort((x, y) => x.start - y.start || (x.side === 'A' ? -1 : 1))
})

function focusRange(r: { start: number; end: number; side: 'A' | 'B' }): void {
  const rowStart = r.start - (r.start % 16)
  if (r.side === 'A') {
    if (rowStart >= windowA.value.base && rowStart < windowA.value.base + windowA.value.bytes.length) {
      focusA.value = rowStart - windowA.value.base
    }
  } else if (rowStart >= windowB.value.base && rowStart < windowB.value.base + windowB.value.bytes.length) {
    focusB.value = rowStart - windowB.value.base
  }
}

const warnings = computed(() => {
  const list: string[] = []
  const a = comparerStore.activeLeft.value
  const b = comparerStore.activeRight.value
  if (a?.truncated || b?.truncated) list.push(t('comparer.truncated'))
  if (result.value?.data.degraded) list.push(t('comparer.degraded'))
  if (result.value?.kind === 'bytes' && (windowA.value.windowed || windowB.value.windowed)) {
    list.push(t('comparer.byteWindow'))
  }
  return list
})
</script>

<style scoped>
.result-panel {
  @apply flex flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}

.result-warnings {
  @apply flex items-center gap-2 px-3 py-1.5 bg-yellow-50 border-b border-yellow-200;
}

.warning-chip {
  @apply text-xs text-yellow-700;
}

.result-empty {
  @apply flex-1 flex items-center justify-center text-sm text-gray-400;
}

.result-stats {
  @apply flex items-center gap-4 px-3 py-1.5 text-xs border-b border-gray-200 bg-gray-50;
}

.stat-add {
  @apply text-green-600 font-semibold;
}

.stat-del {
  @apply text-red-600 font-semibold;
}

.stat-mod {
  @apply text-yellow-600 font-semibold;
}

.stat-sim {
  @apply text-blue-600 font-semibold;
}

.view-toggle {
  @apply flex items-center border border-gray-200 rounded overflow-hidden ml-auto;
}

.view-btn {
  @apply px-2 py-0.5 text-xs text-gray-600 bg-white hover:bg-gray-50;
}

.view-btn + .view-btn {
  @apply border-l border-gray-200;
}

.view-btn.active {
  @apply text-blue-600 bg-blue-50;
}

.result-text {
  @apply flex-1 min-h-0 grid grid-cols-2 gap-px bg-gray-200 overflow-hidden;
}

.text-pane {
  @apply flex flex-col min-h-0 bg-white;
}

.text-pane.unified {
  @apply col-span-2;
}

.pane-title {
  @apply px-3 py-1 text-xs text-gray-500 bg-gray-50 border-b border-gray-100;
}

.pane-body {
  @apply flex-1 min-h-0 overflow-auto p-3 font-mono text-xs leading-5 whitespace-pre-wrap break-all;
}

.text-pane.unified .pane-body {
  @apply whitespace-pre-wrap;
}

.frag-eq {
  @apply text-gray-700;
}

.frag-del {
  @apply bg-red-200 text-red-800 rounded-sm;
}

.frag-add {
  @apply bg-green-200 text-green-800 rounded-sm;
}

.unified-sign {
  @apply inline-block w-4 text-gray-400 select-none;
}

.result-bytes {
  @apply flex-1 min-h-0 flex flex-col overflow-hidden;
}

.byte-panes {
  @apply flex-1 min-h-0 flex gap-2 p-2 overflow-hidden;
}

.byte-ranges {
  @apply border-t border-gray-200 bg-gray-50;
}

.ranges-title {
  @apply px-3 py-1 text-xs font-semibold text-gray-600;
}

.ranges-body {
  @apply flex gap-2 px-3 pb-2 overflow-x-auto;
}

.range-row {
  @apply flex items-center gap-2 px-2 py-1 text-xs bg-white border border-gray-200 rounded
         hover:border-blue-300 transition-colors shrink-0;
}

.range-side {
  @apply font-bold;
}
</style>
