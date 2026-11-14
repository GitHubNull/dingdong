import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'

class EolWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const mark = document.createElement('span')
    mark.className = 'cm-eol-mark'
    mark.textContent = '¶'
    return mark
  }

  ignoreEvent(): boolean {
    return true
  }
}

const eolDecoration = Decoration.widget({
  widget: new EolWidget(),
  side: 1
})

function buildEolDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const docEnd = view.state.doc.length
  for (const range of view.visibleRanges) {
    let position = range.from
    while (position <= range.to) {
      const line = view.state.doc.lineAt(position)
      // 文档最后一行没有换行符时不渲染标记
      if (line.to < docEnd) builder.add(line.to, line.to, eolDecoration)
      if (line.to >= range.to) break
      position = line.to + 1
    }
  }
  return builder.finish()
}

/** 在每条逻辑行尾渲染换行符标记（按可视范围懒构建）。 */
export const eolMarkersExtension = ViewPlugin.fromClass(class {
  decorations: DecorationSet

  constructor(view: EditorView) {
    this.decorations = buildEolDecorations(view)
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = buildEolDecorations(update.view)
    }
  }
}, {
  decorations: plugin => plugin.decorations
})
