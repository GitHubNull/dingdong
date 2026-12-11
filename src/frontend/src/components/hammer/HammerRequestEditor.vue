<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup, EditorView } from 'codemirror'
import { Compartment } from '@codemirror/state'
import { i18n } from '@/i18n'
import { syntaxHighlightEnabled } from '@/stores/syntaxHighlight'
import { httpSyntaxHighlight } from '@/components/views/http/editor/syntaxHighlight'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const host = ref<HTMLDivElement | null>(null)
const highlight = new Compartment()
let view: EditorView | null = null

function highlightExtensions() {
  return syntaxHighlightEnabled.value ? httpSyntaxHighlight() : []
}

onMounted(() => {
  if (!host.value) return
  view = new EditorView({
    doc: props.modelValue,
    parent: host.value,
    extensions: [
      basicSetup,
      highlight.of(highlightExtensions()),
      EditorView.contentAttributes.of({ 'aria-label': i18n.global.t('hammer.panel.requestTitle') }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) emit('update:modelValue', update.state.doc.toString())
      })
    ]
  })
})

watch(() => props.modelValue, (value) => {
  if (!view || value === view.state.doc.toString()) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
})

watch(syntaxHighlightEnabled, () => {
  view?.dispatch({ effects: highlight.reconfigure(highlightExtensions()) })
})

onBeforeUnmount(() => {
  view?.destroy()
  view = null
})
</script>

<template>
  <div ref="host" class="hammer-request-editor" />
</template>

<style scoped>
.hammer-request-editor { @apply h-full min-h-0 overflow-hidden rounded-lg border border-gray-300 bg-white; }
.hammer-request-editor :deep(.cm-editor) { @apply h-full text-sm; }
.hammer-request-editor :deep(.cm-editor.cm-focused) { @apply outline-none ring-2 ring-blue-200; }
.hammer-request-editor :deep(.cm-scroller) { @apply overflow-auto font-mono leading-6; }
.hammer-request-editor :deep(.cm-gutters) { @apply border-r border-gray-200 bg-gray-50 text-gray-400; }
.hammer-request-editor :deep(.cm-activeLineGutter),
.hammer-request-editor :deep(.cm-activeLine) { @apply bg-blue-50/50; }
</style>
