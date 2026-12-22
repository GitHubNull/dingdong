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
        <div v-if="topSpacerHeight > 0" class="hex-spacer" :style="{ height: `${topSpacerHeight}px` }"></div>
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
        <div v-if="bottomSpacerHeight > 0" class="hex-spacer" :style="{ height: `${bottomSpacerHeight}px` }"></div>
      </div>
    </div>
    <HexMinimap :lines="hexModel.lines" :scroll-element="contentElement" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import HexMinimap from './HexMinimap.vue'
import { DEFAULT_CODE_FONT_FAMILY } from '@/stores/codeFontModel'
import { buildHexModelFromBytes } from './composables/useHexDump'
import { hexByteCustomSearch } from './composables/hexSearch'
import { ASCII_HEADER, measureHexColumns, type CellMetric } from './composables/hexMetrics'
import { useHexByteEditor } from './composables/useHexByteEditor'
import { useHexSelection } from './composables/useHexSelection'
import { useHexVirtualRows } from './composables/useHexVirtualRows'
import {
  normalizeSearchOptions,
  useTextSearch,
  type TextSearchOptions,
  type TextSearchResult
} from './composables/useTextSearch'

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

const fontSize = computed(() => props.fontSettings?.size ?? 13)
const lineHeight = computed(() => props.fontSettings?.lineHeight ?? 1.4)
const rowHeight = computed(() => fontSize.value * lineHeight.value)
const viewStyle = computed(() => ({
  fontSize: `${fontSize.value}px`,
  fontFamily: props.fontSettings?.family ?? DEFAULT_CODE_FONT_FAMILY,
  '--hex-line-height': String(lineHeight.value),
  '--hex-row-height': `${rowHeight.value}px`
}))
const hexModel = computed(() => buildHexModelFromBytes(
  props.bytes ?? new TextEncoder().encode(props.content)
))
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

const optionsRef = ref<TextSearchOptions>(normalizeSearchOptions(props.searchOptions))
let scrollToMatchImpl: ((result: TextSearchResult) => void) | null = null
const {
  searchQuery: query,
  searchResults,
  currentMatch,
  contentElement,
  handleSearch,
  findNext,
  findPrevious
} = useTextSearch(() => hexModel.value.searchText, optionsRef, {
  advanceOnEmptyRegexMatch: true,
  customSearch: (search) => hexByteCustomSearch(hexModel.value, search),
  scrollToMatch: (result) => scrollToMatchImpl?.(result)
})

const {
  topSpacerHeight,
  bottomSpacerHeight,
  renderedLines,
  scrollToMatch,
  readViewport,
  scheduleViewport,
  attachViewport
} = useHexVirtualRows({
  lines: computed(() => hexModel.value.lines),
  rowHeight,
  contentElement,
  searchResults,
  currentMatch
})
scrollToMatchImpl = scrollToMatch

let triggerByteEdit: ((event: MouseEvent) => void) | null = null
const {
  beginSelection,
  selectionStyle,
  currentByteStyle,
  byteAtPointer,
  resetSelection
} = useHexSelection({
  hexModel,
  columnMetrics,
  asciiMetrics,
  editable: () => props.editable,
  beginByteEdit: (event) => triggerByteEdit?.(event)
})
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
triggerByteEdit = (event) => { void beginByteEdit(event) }

function measureColumns() {
  const metrics = measureHexColumns(contentElement.value)
  if (metrics.columns.length) columnMetrics.value = metrics.columns
  if (metrics.ascii.length) asciiMetrics.value = metrics.ascii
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
  resetSelection()
  resetEditingByte()
  if (query.value) handleSearch()
  nextTick(() => {
    measureColumns()
    readViewport()
  })
})
watch(() => props.fontSettings, () => nextTick(() => {
  measureColumns()
  scheduleViewport()
}), { deep: true })
watch([searchResults, currentMatch], () => {
  emit('search-results', { count: searchResults.value.length, currentIndex: currentMatch.value })
}, { immediate: true })
onMounted(() => {
  attachViewport(contentElement.value)
  nextTick(measureColumns)
  document.fonts?.ready.then(() => nextTick(measureColumns))
})
defineExpose({ findNext, findPrevious })
</script>

<style scoped src="./HttpHexView.styles.css"></style>
