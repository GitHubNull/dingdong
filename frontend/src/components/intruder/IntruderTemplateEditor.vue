<template>
  <div class="template-editor">
    <div class="editor-backdrop" ref="backdropRef" aria-hidden="true">
      <pre class="whitespace-pre-wrap"><span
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
      wrap="soft"
      @input="handleInput"
      @scroll="syncScroll"
    ></textarea>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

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

const syncScroll = () => {
  const textarea = textareaRef.value
  const backdrop = backdropRef.value
  if (!textarea || !backdrop) return
  backdrop.scrollTop = textarea.scrollTop
  backdrop.scrollLeft = textarea.scrollLeft
}

function getSelection(): { start: number; end: number } | null {
  const textarea = textareaRef.value
  if (!textarea) return null
  return { start: textarea.selectionStart, end: textarea.selectionEnd }
}

defineExpose({ getSelection })
</script>

<style scoped>
.template-editor {
  @apply relative flex-1 min-h-0 overflow-hidden bg-white;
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
  @apply m-0 whitespace-pre-wrap;
}

.editor-input {
  @apply w-full h-full resize-none border-0 outline-none bg-transparent text-transparent caret-gray-900;
  white-space: pre;
  overflow: auto;
}

.editor-input::selection {
  background: rgba(59, 130, 246, 0.25);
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
