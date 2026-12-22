import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { Compartment, EditorState, Prec, Transaction, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLineGutter, keymap, type ViewUpdate } from '@codemirror/view'
import { deleteLine, history, historyKeymap } from '@codemirror/commands'
import { theme } from '@/stores/theme'
import { syntaxHighlightEnabled } from '@/stores/syntaxHighlight'
import {
  normalizeSearchOptions,
  useTextSearch,
  type TextSearchConfig,
  type TextSearchOptions
} from './useTextSearch'
import { copyLineGutter } from '../editor/lineNumberGutter'
import { eolMarkersExtension } from '../editor/eolWidget'
import { searchHighlightPlugin, updateSearchHighlights } from '../editor/searchHighlight'
import { httpSyntaxHighlight, programmaticDocSync } from '../editor/syntaxHighlight'

export interface SearchResultsPayload {
  count: number
  currentIndex: number
}

export interface UseHttpMessageEditorOptions {
  host: Ref<HTMLElement | null>
  content: () => string
  editable: () => boolean
  showLineNumbers: () => boolean
  softWrap: () => boolean
  showEol: () => boolean
  searchQuery: () => string | undefined
  searchOptions: () => TextSearchOptions | undefined
  searchConfig?: TextSearchConfig
  copyLineLabel: () => string
  onSearchResults: (payload: SearchResultsPayload) => void
  onUpdateText: (text: string) => void
}

/** 原始/美化报文共用的 CodeMirror 编辑器：编辑、搜索高亮、行号复制、换行符标记。 */
export function useHttpMessageEditor(options: UseHttpMessageEditorOptions) {
  const docText = ref('')
  const optionsRef = ref<TextSearchOptions>(normalizeSearchOptions(options.searchOptions()))

  const {
    searchQuery,
    searchResults,
    currentMatch,
    handleSearch,
    findNext,
    findPrevious
  } = useTextSearch(() => docText.value, optionsRef, options.searchConfig)

  const editableCompartment = new Compartment()
  const wrapCompartment = new Compartment()
  const gutterCompartment = new Compartment()
  const eolCompartment = new Compartment()
  const themeCompartment = new Compartment()
  const highlightCompartment = new Compartment()

  let editor: EditorView | null = null
  let emitTimer: ReturnType<typeof setTimeout> | null = null
  let localEditActive = false
  let syncing = false
  let mounted = false

  const normalizeText = (text: string) => text.replace(/\r\n?/g, '\n')

  function editableExtensions(): Extension {
    return [
      EditorState.readOnly.of(!options.editable()),
      EditorView.editable.of(options.editable())
    ]
  }

  function gutterExtensions(): Extension {
    return options.showLineNumbers() ? copyLineGutter(options.copyLineLabel()) : []
  }

  /** 语法高亮开关：关闭时整个扩展移除，装饰随 Compartment 重算清空。 */
  function highlightExtensions(): Extension {
    return syntaxHighlightEnabled.value ? httpSyntaxHighlight() : []
  }

  // 颜色全部走 CSS 变量（随 data-theme 翻转），dark 标志只切换 CodeMirror 内置默认色
  function themeExtensions(): Extension {
    return EditorView.theme({
      '&': {
        backgroundColor: 'rgb(var(--c-white))',
        color: 'rgb(var(--c-gray-800))'
      },
      '.cm-content': { caretColor: 'rgb(var(--c-blue-500))' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'rgb(var(--c-blue-500))' },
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
    }, { dark: theme.value === 'dark' })
  }

  function deleteLineCommand(view: EditorView): boolean {
    return options.editable() ? deleteLine(view) : false
  }

  function scheduleEmit() {
    if (!options.editable()) return
    if (emitTimer) clearTimeout(emitTimer)
    emitTimer = setTimeout(() => {
      emitTimer = null
      options.onUpdateText(docText.value)
      // 防抖提交完成后本地编辑即已同步，必须解除标记；
      // 否则标记滞留为 true，后续外部更新（如会话替换请求）会被 content watch 的守卫永久拦截
      localEditActive = false
    }, 300)
  }

  function flushEmit() {
    if (emitTimer) {
      clearTimeout(emitTimer)
      emitTimer = null
    }
    if (localEditActive && options.editable()) {
      options.onUpdateText(docText.value)
    }
    localEditActive = false
  }

  function handleUpdate(update: ViewUpdate) {
    if (!update.docChanged || syncing) return
    docText.value = update.state.doc.toString()
    localEditActive = true
    scheduleEmit()
    if (searchQuery.value) handleSearch()
    else refreshHighlights()
  }

  function syncDoc(text: string) {
    if (!editor) return
    if (normalizeText(editor.state.doc.toString()) === normalizeText(text)) return

    syncing = true
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: text },
      annotations: [Transaction.addToHistory.of(false), programmaticDocSync.of(true)]
    })
    syncing = false
    docText.value = editor.state.doc.toString()
    localEditActive = false
    handleSearch()
  }

  function refreshHighlights() {
    if (!editor) return
    updateSearchHighlights(editor, searchResults.value, currentMatch.value)
  }

  function scrollToCurrent() {
    if (!editor) return
    if (options.searchOptions()?.autoScroll === false) return
    const match = searchResults.value[currentMatch.value]
    if (!match) return
    editor.dispatch({
      effects: EditorView.scrollIntoView(match.start, { y: 'center' })
    })
  }

  function createExtensions(): Extension {
    return [
      history(),
      drawSelection(),
      highlightActiveLineGutter(),
      keymap.of([...historyKeymap]),
      Prec.high(keymap.of([
        { key: 'Mod-d', run: deleteLineCommand },
        { key: 'Ctrl-d', run: deleteLineCommand }
      ])),
      editableCompartment.of(editableExtensions()),
      themeCompartment.of(themeExtensions()),
      wrapCompartment.of(options.softWrap() ? EditorView.lineWrapping : []),
      gutterCompartment.of(gutterExtensions()),
      eolCompartment.of(options.showEol() ? eolMarkersExtension : []),
      highlightCompartment.of(highlightExtensions()),
      EditorView.updateListener.of(handleUpdate),
      EditorView.domEventHandlers({
        blur: () => flushEmit(),
        // 右键（如会话替换菜单）先提交待定编辑：保证菜单动作读到最新报文，
        // 且 localEditActive 归零后替换结果能同步回编辑器
        contextmenu: () => {
          flushEmit()
          return false
        }
      }),
      searchHighlightPlugin
    ]
  }

  onMounted(() => {
    const host = options.host.value
    if (!host) return

    docText.value = normalizeText(options.content() || '')
    editor = new EditorView({
      doc: docText.value,
      parent: host,
      extensions: createExtensions()
    })
    mounted = true
    searchQuery.value = options.searchQuery() ?? ''
    handleSearch()
  })

  onBeforeUnmount(() => {
    if (emitTimer) clearTimeout(emitTimer)
    emitTimer = null
    editor?.destroy()
    editor = null
  })

  watch(() => options.content(), value => {
    if (!mounted || !editor) return
    if (localEditActive && editor.hasFocus) return
    syncDoc(value)
  })

  watch(() => options.editable(), () => {
    editor?.dispatch({ effects: editableCompartment.reconfigure(editableExtensions()) })
  })

  watch(theme, () => {
    editor?.dispatch({ effects: themeCompartment.reconfigure(themeExtensions()) })
  })

  watch(syntaxHighlightEnabled, () => {
    editor?.dispatch({ effects: highlightCompartment.reconfigure(highlightExtensions()) })
  })

  watch(() => options.softWrap(), value => {
    editor?.dispatch({
      effects: wrapCompartment.reconfigure(value ? EditorView.lineWrapping : [])
    })
  })

  watch(() => options.showLineNumbers(), () => {
    editor?.dispatch({ effects: gutterCompartment.reconfigure(gutterExtensions()) })
  })

  watch(() => options.showEol(), value => {
    editor?.dispatch({
      effects: eolCompartment.reconfigure(value ? eolMarkersExtension : [])
    })
  })

  watch(() => options.copyLineLabel(), () => {
    if (!options.showLineNumbers()) return
    editor?.dispatch({ effects: gutterCompartment.reconfigure(gutterExtensions()) })
  })

  watch(() => options.searchQuery(), value => {
    searchQuery.value = value ?? ''
    if (!mounted) return
    handleSearch()
  })

  watch(() => options.searchOptions(), value => {
    optionsRef.value = normalizeSearchOptions(value)
    if (!mounted) return
    handleSearch()
  }, { deep: true })

  watch([searchResults, currentMatch], () => {
    options.onSearchResults({
      count: searchResults.value.length,
      currentIndex: currentMatch.value
    })
    refreshHighlights()
    scrollToCurrent()
  }, { immediate: true })

  return { findNext, findPrevious }
}
