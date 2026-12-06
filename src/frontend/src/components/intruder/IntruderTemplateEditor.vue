<template>
  <div class="template-editor">
    <div class="editor-gutter" aria-hidden="true" :style="{ width: gutterWidth }">
      <div class="gutter-lines" :style="{ transform: `translateY(${-gutterOffset}px)` }">
        <div v-for="line in lineCount" :key="line">{{ line }}</div>
      </div>
    </div>

    <div class="editor-body">
      <div class="editor-backdrop" ref="backdropRef" aria-hidden="true">
        <pre class="whitespace-pre"><span
          v-for="(segment, index) in highlightSegments"
          :key="index"
          :class="segment.marker ? `marker marker-${segment.positionIndex % 8}` : null"
        >{{ segment.text }}</span></pre>
      </div>
      <textarea
        ref="textareaRef"
        class="editor-input"
        :value="text"
        :readonly="readonly"
        spellcheck="false"
        wrap="off"
        @input="handleInput"
        @keydown="handleKeydown"
        @scroll="syncScroll"
      ></textarea>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'

import { deleteLineAt, isDeleteLineShortcut } from '@/utils/deleteLine'
import type { RenderedMarker } from './templateMarkers'

interface Props {
  text: string
  markers: RenderedMarker[]
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false
})

const emit = defineEmits<{
  'update:text': [value: string]
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const backdropRef = ref<HTMLElement>()
const gutterOffset = ref(0)

const lineCount = computed(() => props.text.split('\n').length)
const gutterWidth = computed(() => {
  const digits = String(lineCount.value).length
  return `${Math.max(36, digits * 8 + 18)}px`
})

interface Segment {
  text: string
  marker: boolean
  positionIndex: number
}

const highlightSegments = computed<Segment[]>(() => {
  const segments: Segment[] = []
  const markers = [...props.markers].sort((a, b) => a.start - b.start)
  let cursor = 0
  for (const marker of markers) {
    if (marker.start > cursor) {
      segments.push({ text: props.text.slice(cursor, marker.start), marker: false, positionIndex: -1 })
    }
    if (marker.end > marker.start) {
      segments.push({
        text: props.text.slice(marker.start, marker.end),
        marker: true,
        positionIndex: marker.positionIndex
      })
    }
    cursor = Math.max(cursor, marker.end)
  }
  if (cursor < props.text.length) {
    segments.push({ text: props.text.slice(cursor), marker: false, positionIndex: -1 })
  }
  return segments
})

const handleInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement
  emit('update:text', target.value)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (props.readonly || !isDeleteLineShortcut(event)) return
  event.preventDefault()
  const textarea = event.target as HTMLTextAreaElement
  const result = deleteLineAt(textarea.value, textarea.selectionStart, textarea.selectionEnd)
  emit('update:text', result.text)
  nextTick(() => {
    const element = textareaRef.value
    if (!element) return
    element.focus()
    element.setSelectionRange(result.caret, result.caret)
    syncScroll()
  })
}

const syncScroll = () => {
  const textarea = textareaRef.value
  const backdrop = backdropRef.value
  if (!textarea || !backdrop) return
  backdrop.scrollTop = textarea.scrollTop
  backdrop.scrollLeft = textarea.scrollLeft
  gutterOffset.value = textarea.scrollTop
}

function getSelection(): { start: number; end: number } | null {
  const textarea = textareaRef.value
  if (!textarea) return null
  return { start: textarea.selectionStart, end: textarea.selectionEnd }
}

function setSelection(start: number, end: number): void {
  const textarea = textareaRef.value
  if (!textarea) return
  textarea.focus()
  textarea.setSelectionRange(start, end)
}

function focus(): void {
  textareaRef.value?.focus()
}

function resetScroll(): void {
  const textarea = textareaRef.value
  if (!textarea) return
  textarea.scrollTop = 0
  textarea.scrollLeft = 0
  syncScroll()
}

defineExpose({ getSelection, setSelection, focus, resetScroll })
</script>

<style scoped>
.template-editor {
  @apply relative flex flex-1 min-h-0 overflow-hidden bg-white;
}

.editor-gutter {
  @apply shrink-0 overflow-hidden bg-gray-50 border-r border-gray-200;
}

.gutter-lines {
  @apply text-right text-gray-400 select-none;
  font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  padding-top: 8px;
  will-change: transform;
}

.gutter-lines > div {
  padding-right: 6px;
}

.editor-body {
  @apply relative flex-1 min-w-0;
}

.editor-backdrop,
.editor-input {
  @apply absolute inset-0 m-0 p-2;
  font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  tab-size: 4;
}

.editor-backdrop {
  @apply overflow-hidden pointer-events-none text-gray-800;
}

.editor-backdrop pre {
  @apply m-0 whitespace-pre;
  width: max-content;
  min-width: 100%;
}

.editor-input {
  @apply w-full h-full resize-none border-0 outline-none bg-transparent text-transparent caret-gray-900;
  white-space: pre;
  overflow: auto;
}

.editor-input::selection {
  background: rgb(var(--c-blue-500) / 0.25);
}

.marker {
  @apply rounded-sm;
}

.marker-0 { @apply bg-blue-200 text-blue-900; }
.marker-1 { @apply bg-orange-200 text-orange-900; }
.marker-2 { @apply bg-green-200 text-green-900; }
.marker-3 { @apply bg-purple-200 text-purple-900; }
.marker-4 { @apply bg-red-200 text-red-900; }
.marker-5 { @apply bg-cyan-200 text-cyan-900; }
.marker-6 { @apply bg-pink-200 text-pink-900; }
.marker-7 { @apply bg-yellow-200 text-yellow-900; }
</style>
