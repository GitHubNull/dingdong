/**
 * HTTP 报文语法高亮的 CodeMirror 扩展（胶水层）。
 * token 计算复用 httpSyntax.ts 纯函数；颜色来自全局 .dd-tok-* CSS 变量，
 * 主题切换无需重算。结构仿同目录 searchHighlight.ts 先例：
 * ViewPlugin + decorations facet + dispatch({}) 触发重绘。
 */
import { Annotation, RangeSetBuilder, type Extension } from '@codemirror/state'
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate
} from '@codemirror/view'
import { tokenizeMessage } from './httpSyntax'

/** 可编辑场景的重算防抖：避免每次击键全量解析。 */
const REBUILD_DEBOUNCE_MS = 150

/**
 * 程序化整篇同步（选中另一条报文）标记：带此注解的事务立即重算装饰，
 * 不再延后 150ms 二次 dispatch（避免选中后的第二帧全篇重绘）。
 */
export const programmaticDocSync = Annotation.define<boolean>()

function isProgrammaticSync(update: ViewUpdate): boolean {
  return update.transactions.some(transaction => transaction.annotation(programmaticDocSync) === true)
}

class SyntaxHighlightPlugin {
  decorations: DecorationSet = Decoration.none
  private timer: ReturnType<typeof setTimeout> | null = null
  private editor: EditorView

  constructor(view: EditorView) {
    this.editor = view
    this.rebuild()
  }

  update(update: ViewUpdate) {
    this.editor = update.view
    if (!update.docChanged) return
    if (isProgrammaticSync(update)) {
      this.clearTimer()
      this.rebuild()
      return
    }
    this.schedule()
  }

  destroy() {
    this.clearTimer()
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private schedule() {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      this.rebuild()
      // 触发重绘：decorations facet 在下一更新周期读取最新值
      this.editor.dispatch({})
    }, REBUILD_DEBOUNCE_MS)
  }

  private rebuild() {
    const doc = this.editor.state.doc
    const tokens = tokenizeMessage(doc.toString())
    const length = doc.length
    const builder = new RangeSetBuilder<Decoration>()
    for (const token of tokens) {
      if (token.from >= token.to || token.from >= length) continue
      builder.add(token.from, Math.min(token.to, length), Decoration.mark({ class: token.className }))
    }
    this.decorations = builder.finish()
  }
}

/** 报文语法高亮扩展；开关状态由调用方经 Compartment 增删本扩展控制。 */
export function httpSyntaxHighlight(): Extension {
  return ViewPlugin.fromClass(SyntaxHighlightPlugin, {
    decorations: plugin => plugin.decorations
  })
}
