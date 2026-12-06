<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup, EditorView } from 'codemirror'
import { Compartment } from '@codemirror/state'
import { go, goLanguage } from '@codemirror/lang-go'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { i18n } from '@/i18n'
import { theme } from '@/stores/theme'
import { goCompletion } from './goCompletion'

const props = withDefaults(defineProps<{
  modelValue: string
  disabled?: boolean
  readonly?: boolean
}>(), { disabled: false, readonly: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const host = ref<HTMLDivElement | null>(null)
const editable = new Compartment()
const themeCompartment = new Compartment()
let view: EditorView | null = null

function isEditable() {
  return !props.disabled && !props.readonly
}

// 墨夜金钟语法色（goldBright/金/绿/蓝灰），亮色沿用 basicSetup 默认高亮
const darkHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword], color: '#E8C97A' },
  { tag: [tags.string, tags.special(tags.string)], color: '#7FCFA9' },
  { tag: [tags.number, tags.bool, tags.null], color: '#E2A33B' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#6E7987', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#8FB8E8' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: '#63BF8F' },
  { tag: [tags.operator, tags.punctuation], color: '#9AA3AF' },
  { tag: [tags.variableName, tags.propertyName], color: '#F2EFE8' },
  { tag: [tags.meta, tags.annotation], color: '#BB9BE6' },
  { tag: tags.invalid, color: '#E5533D' }
])

function themeExtensions() {
  const dark = theme.value === 'dark'
  return [
    EditorView.theme({
      '&': { backgroundColor: 'rgb(var(--c-white))', color: 'rgb(var(--c-gray-800))' },
      '.cm-content': { caretColor: 'rgb(var(--c-blue-500))' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: 'rgb(var(--c-blue-500) / 0.22)'
      },
      '.cm-gutters': {
        backgroundColor: 'rgb(var(--c-slate-50))',
        color: 'rgb(var(--c-slate-400))',
        border: 'none'
      },
      '.cm-activeLineGutter': { backgroundColor: 'rgb(var(--c-slate-100))' },
      '.cm-activeLine': { backgroundColor: 'rgb(var(--c-blue-50) / 0.35)' }
    }, { dark }),
    dark ? syntaxHighlighting(darkHighlight) : []
  ]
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
      themeCompartment.of(themeExtensions()),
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
watch(theme, () => {
  view?.dispatch({ effects: themeCompartment.reconfigure(themeExtensions()) })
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
