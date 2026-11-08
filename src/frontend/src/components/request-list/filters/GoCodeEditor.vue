<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup, EditorView } from 'codemirror'
import { Compartment } from '@codemirror/state'
import { go, goLanguage } from '@codemirror/lang-go'
import { i18n } from '@/i18n'
import { goCompletion } from './goCompletion'

const props = withDefaults(defineProps<{
  modelValue: string
  disabled?: boolean
  readonly?: boolean
}>(), { disabled: false, readonly: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const host = ref<HTMLDivElement | null>(null)
const editable = new Compartment()
let view: EditorView | null = null

function isEditable() {
  return !props.disabled && !props.readonly
}
function focus() {
  view?.focus()
}

onMounted(() => {
  if (!host.value) return
  view = new EditorView({
    doc: props.modelValue,
    parent: host.value,
    extensions: [
      basicSetup,
      go(),
      goLanguage.data.of({ autocomplete: goCompletion }),
      editable.of(EditorView.editable.of(isEditable())),
      EditorView.contentAttributes.of({ 'aria-label': i18n.global.t('filter.script.editorLabel') }),
      EditorView.updateListener.of(update => {
        if (update.docChanged) emit('update:modelValue', update.state.doc.toString())
      })
    ]
  })
})

watch(() => props.modelValue, value => {
  if (!view || value === view.state.doc.toString()) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
})
watch(() => [props.disabled, props.readonly], () => {
  view?.dispatch({ effects: editable.reconfigure(EditorView.editable.of(isEditable())) })
})
onBeforeUnmount(() => {
  view?.destroy()
  view = null
})
defineExpose({ focus })
</script>

<template>
  <div ref="host" class="go-code-editor" />
</template>

<style scoped>
.go-code-editor { @apply h-full min-h-0 overflow-hidden rounded-lg border border-gray-300 bg-white; }
.go-code-editor :deep(.cm-editor) { @apply h-full text-sm; }
.go-code-editor :deep(.cm-editor.cm-focused) { @apply outline-none ring-2 ring-blue-200; }
.go-code-editor :deep(.cm-scroller) { @apply overflow-auto font-mono leading-6; }
.go-code-editor :deep(.cm-gutters) { @apply border-r border-gray-200 bg-gray-50 text-gray-400; }
.go-code-editor :deep(.cm-activeLineGutter),
.go-code-editor :deep(.cm-activeLine) { @apply bg-blue-50/50; }
.go-code-editor :deep(.cm-tooltip) { @apply z-50 rounded-md border border-gray-200 shadow-lg; }
.go-code-editor :deep(.cm-completionDetail) { @apply font-mono text-xs text-gray-500; }
</style>
