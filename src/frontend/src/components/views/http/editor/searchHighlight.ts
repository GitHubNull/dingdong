import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import type { TextSearchResult } from '../composables/useTextSearch'

const matchDecoration = Decoration.mark({ class: 'cm-search-match' })
const currentDecoration = Decoration.mark({ class: 'cm-search-match cm-search-current' })

class SearchHighlightPlugin {
  decorations: DecorationSet = Decoration.none
  private matches: TextSearchResult[] = []
  private current = 0
  private editor: EditorView

  constructor(view: EditorView) {
    this.editor = view
  }

  update(update: ViewUpdate) {
    this.editor = update.view
    if (update.docChanged) this.rebuild()
  }

  setMatches(matches: TextSearchResult[], current: number) {
    this.matches = matches
    this.current = current
    this.rebuild()
    this.editor.dispatch({})
  }

  private rebuild() {
    const length = this.editor.state.doc.length
    const builder = new RangeSetBuilder<Decoration>()
    this.matches.forEach((result, index) => {
      if (result.start >= result.end || result.start >= length) return
      const end = Math.min(result.end, length)
      builder.add(
        result.start,
        end,
        index === this.current ? currentDecoration : matchDecoration
      )
    })
    this.decorations = builder.finish()
  }
}

export const searchHighlightPlugin = ViewPlugin.fromClass(SearchHighlightPlugin, {
  decorations: plugin => plugin.decorations
})

export function updateSearchHighlights(
  view: EditorView,
  matches: TextSearchResult[],
  current: number
): void {
  view.plugin(searchHighlightPlugin)?.setMatches(matches, current)
}
