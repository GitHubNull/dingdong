<template>
  <div class="http-hex-view" :style="viewStyle">
    <div ref="contentElement" class="hex-scroll">
      <div class="hex-table" :style="gridStyle">
        <div class="hex-row hex-header">
          <div v-if="showLineNumbers" class="hex-offset"></div>
          <div class="hex-column-title">
            <template v-if="hexColumns.length">
              <span
                v-for="column in hexColumns"
                :key="column.label"
                class="hex-column-label"
                :style="{ left: `${column.left}px` }"
              >{{ column.label }}</span>
            </template>
          </div>
          <div class="ascii-column-title">
            <template v-if="asciiColumns.length">
              <span
                v-for="column in asciiColumns"
                :key="column.label"
                class="hex-column-label"
                :style="{ left: `${column.left}px` }"
              >{{ column.label }}</span>
            </template>
          </div>
        </div>
        <div v-for="row in renderedLines" :key="row.line.offset" class="hex-row hex-data-row">
          <div v-if="showLineNumbers" class="hex-offset">{{ row.line.address }}</div>
          <div
            class="hex-cell"
            data-byte-region="hex"
            :data-offset="row.line.offset"
            :title="editable ? t('request.viewer.hexEditTitle') : undefined"
            @pointerdown="beginSelection($event)"
            @dblclick.stop="beginByteEdit($event)"
          >
            <span v-if="selectionStyle(row.line, 'hex')" class="byte-selection" :style="selectionStyle(row.line, 'hex')"></span>
            <span v-if="currentByteStyle(row.line, 'hex')" class="byte-current" :style="currentByteStyle(row.line, 'hex')"></span>
            <span class="cell-text" v-html="row.hexHtml"></span>
            <span
              v-if="editingByte && editingByte.lineOffset === row.line.offset"
              class="byte-editor"
              :style="{ left: `${editingByte.left}px`, width: `${editingByte.width}px` }"
              @pointerdown.stop
              @dblclick.stop
            >
              <input
                v-model="editingByte.text"
                class="byte-editor-input"
                maxlength="2"
                autocomplete="off"
                spellcheck="false"
                :title="t('request.viewer.hexInputHint')"
                @input="sanitizeEditingByte"
                @keydown.enter.prevent="commitEditingByte"
                @keydown.tab.prevent="commitEditingByte"
                @keydown.esc.prevent="cancelEditingByte"
              />
            </span>
          </div>
          <div
            class="hex-cell ascii-cell"
            data-byte-region="ascii"
            :data-offset="row.line.offset"
            @pointerdown="beginSelection($event)"
          >
            <span v-if="selectionStyle(row.line, 'ascii')" class="byte-selection" :style="selectionStyle(row.line, 'ascii')"></span>
            <span v-if="currentByteStyle(row.line, 'ascii')" class="byte-current" :style="currentByteStyle(row.line, 'ascii')"></span>
            <span class="cell-text" v-html="row.asciiHtml"></span>
          </div>
        </div>
      </div>
    </div>
    <HexMinimap :lines="hexModel.lines" :scroll-element="contentElement" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import HexMinimap from './HexMinimap.vue'
import { DEFAULT_CODE_FONT_FAMILY } from '@/stores/codeFontModel'
import { buildHexModelFromBytes, type HexLine } from './composables/useHexDump'
import {
  byteIndexFromColumn, hexCharacterForByte, normalizeByteRange, selectionForLine, type HexRegion
} from './composables/hexSelection'
import { hexByteCustomSearch, highlightHexRegion } from './composables/hexSearch'
import { ASCII_HEADER, indexAtPosition, measureHexColumns, metricSpan, type CellMetric } from './composables/hexMetrics'
import { useHexByteEditor } from './composables/useHexByteEditor'
import { normalizeSearchOptions, useTextSearch, type TextSearchOptions } from './composables/useTextSearch'

interface FontSettings { family: string; size: number; lineHeight: number }

interface Props {
  content: string
  bytes?: Uint8Array | null
  editable?: boolean
  fontSettings?: FontSettings
  showLineNumbers?: boolean
  searchQuery?: string
  searchOptions?: TextSearchOptions
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  bytes: null,
  editable: false,
  showLineNumbers: true,
  searchQuery: ''
})

const emit = defineEmits<{
  'search-results': [payload: { count: number; currentIndex: number }]
  'update-bytes': [bytes: Uint8Array]
}>()

const viewStyle = computed(() => ({
  fontSize: `${props.fontSettings?.size ?? 13}px`,
  fontFamily: props.fontSettings?.family ?? DEFAULT_CODE_FONT_FAMILY,
  '--hex-line-height': String(props.fontSettings?.lineHeight ?? 1.4)
}))
const gridStyle = computed(() => ({
  '--hex-columns': `${props.showLineNumbers ? `${hexModel.value.addressWidth}ch` : '0px'} 49ch 16ch`
}))
const columnMetrics = ref<CellMetric[]>([])
const asciiMetrics = ref<CellMetric[]>([])
const hexColumns = computed(() => columnMetrics.value.map((metric, column) => ({
  label: column.toString(16).toUpperCase(),
  left: metric.left
})))
const asciiColumns = computed(() => asciiMetrics.value.map((metric, column) => ({
  label: ASCII_HEADER[column],
  left: metric.left
})))

const hexModel = computed(() => buildHexModelFromBytes(
  props.bytes ?? new TextEncoder().encode(props.content)
))
const optionsRef = ref<TextSearchOptions>(normalizeSearchOptions(props.searchOptions))
const {
  searchQuery: query,
  searchResults,
  currentMatch,
  contentElement,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(() => hexModel.value.searchText, optionsRef, { advanceOnEmptyRegexMatch: true, customSearch: (query) => hexByteCustomSearch(hexModel.value, query) })

const renderedLines = computed(() => hexModel.value.lines.map(line => ({
  line,
  hexHtml: highlightHexRegion(line, 'hex', searchResults.value, currentMatch.value),
  asciiHtml: highlightHexRegion(line, 'ascii', searchResults.value, currentMatch.value)
})))

const selectionAnchor = ref<number | null>(null)
const selectionFocus = ref<number | null>(null)
const {
  editingByte,
  beginByteEdit,
  sanitizeEditingByte,
  cancelEditingByte,
  commitEditingByte,
  resetEditingByte
} = useHexByteEditor({
  editable: () => props.editable,
  bytes: () => hexModel.value.bytes,
  columnMetrics: () => columnMetrics.value,
  contentElement: () => contentElement.value,
  byteAtPointer,
  onUpdate: bytes => emit('update-bytes', bytes)
})
const selectedRange = computed(() => selectionAnchor.value === null || selectionFocus.value === null
  ? null
  : normalizeByteRange(selectionAnchor.value, selectionFocus.value, hexModel.value.bytes.length))
let dragging = false
function measureColumns() {
  const metrics = measureHexColumns(contentElement.value)
  if (metrics.columns.length) columnMetrics.value = metrics.columns
  if (metrics.ascii.length) asciiMetrics.value = metrics.ascii
}

function metricsFor(region: HexRegion) {
  return region === 'hex' ? columnMetrics.value : asciiMetrics.value
}

function selectionStyle(line: HexLine, region: HexRegion) {
  const selected = selectionForLine(line, selectedRange.value)
  if (!selected) return null
  const span = metricSpan(metricsFor(region), selected.start, selected.end)
  return span ? { left: `${span.left}px`, width: `${span.width}px` } : null
}

function currentByteStyle(line: HexLine, region: HexRegion) {
  const focus = selectionFocus.value
  if (focus === null || focus < line.offset || focus >= line.offset + line.byteCount) return null
  const span = metricSpan(metricsFor(region), focus - line.offset, focus - line.offset)
  return span ? { left: `${span.left}px`, width: `${span.width}px` } : null
}

function byteAtPointer(event: MouseEvent | PointerEvent, element: HTMLElement): number | null {
  const line = hexModel.value.lines[Number(element.dataset.offset) / 16]
  const region = element.dataset.byteRegion as HexRegion
  const metrics = metricsFor(region)
  if (!line || !region || !metrics.length) return null
  const index = indexAtPosition(event.clientX - element.getBoundingClientRect().left, metrics)
  if (index === null) return null
  const column = region === 'hex' ? hexCharacterForByte(index) : index
  return byteIndexFromColumn(line, region, column)
}

function moveSelection(event: PointerEvent) {
  if (!dragging) return
  const element = document.elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>('[data-byte-region]')
  if (!element) return
  const index = byteAtPointer(event, element)
  if (index !== null) selectionFocus.value = index
}

function endSelection() {
  dragging = false
  window.removeEventListener('pointermove', moveSelection)
  window.removeEventListener('pointerup', endSelection)
}

let lastByteDown = { offset: -1, time: 0 }

function beginSelection(event: PointerEvent) {
  if (event.button !== 0) return
  const resolved = byteAtPointer(event, event.currentTarget as HTMLElement)
  if (resolved === null) return
  const now = performance.now()
  const repeatedByte = resolved === lastByteDown.offset && now - lastByteDown.time < 500
  const clickedSelectedByte = selectionAnchor.value === resolved && selectionFocus.value === resolved
  if (props.editable && (repeatedByte || clickedSelectedByte)) {
    lastByteDown = { offset: -1, time: 0 }
    void beginByteEdit(event)
    return
  }
  lastByteDown = { offset: resolved, time: now }
  selectionAnchor.value = resolved
  selectionFocus.value = resolved
  dragging = true
  window.addEventListener('pointermove', moveSelection)
  window.addEventListener('pointerup', endSelection, { once: true })
}

watch(() => props.searchOptions, options => {
  if (!options) return
  optionsRef.value = normalizeSearchOptions(options)
  if (query.value) handleSearch()
}, { deep: true })
watch(() => props.searchQuery, value => {
  query.value = value ?? ''
  handleSearch()
}, { immediate: true })
watch(hexModel, () => {
  selectionAnchor.value = null
  selectionFocus.value = null
  resetEditingByte()
  if (query.value) handleSearch()
  nextTick(measureColumns)
})
watch(() => props.fontSettings, () => nextTick(measureColumns), { deep: true })
watch([searchResults, currentMatch], () => {
  emit('search-results', { count: searchResults.value.length, currentIndex: currentMatch.value })
}, { immediate: true })
onMounted(() => {
  nextTick(measureColumns)
  document.fonts?.ready.then(() => nextTick(measureColumns))
})
onBeforeUnmount(endSelection)
defineExpose({ findNext, findPrevious })
</script>

<style scoped src="./HttpHexView.styles.css"></style>
