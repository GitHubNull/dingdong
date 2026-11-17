import { gutter, GutterMarker } from '@codemirror/view'
import { copyTextToClipboard } from '@/utils/clipboard'
import { toast } from '@/composables/useToast'
import { i18n } from '@/i18n'

const COPY_ICON = '<svg class="cm-copy-gutter-icon-copy" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="5.5" y="5.5" width="7" height="7" rx="1.2"/><path d="M3.5 10.5V4.2c0-.4.3-.7.7-.7h6.3"/></svg>'
const CHECK_ICON = '<svg class="cm-copy-gutter-icon-check" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6"/></svg>'

class CopyLineMarker extends GutterMarker {
  constructor(
    readonly display: string,
    readonly copyLabel: string
  ) {
    super()
  }

  eq(other: GutterMarker): boolean {
    return other instanceof CopyLineMarker
      && other.display === this.display
      && other.copyLabel === this.copyLabel
  }

  toDOM(): Node {
    const line = document.createElement('span')
    line.className = 'cm-copy-gutter-line'

    const number = document.createElement('span')
    number.className = 'cm-copy-gutter-number'
    number.textContent = this.display

    const copy = document.createElement('span')
    copy.className = 'cm-copy-gutter-copy'
    copy.title = this.copyLabel
    copy.innerHTML = COPY_ICON + CHECK_ICON

    line.append(number, copy)
    return line
  }
}

async function copyLineText(text: string): Promise<boolean> {
  const copied = await copyTextToClipboard(text)
  if (!copied) {
    toast.error(i18n.global.t('common.copyFailed'))
  }
  return copied
}

/** 行号位数：决定 spacer 宽度，保证虚拟滚动下列宽稳定。 */
function digitCount(lines: number): number {
  return String(lines).length
}

/** 行号 gutter：悬浮显示复制图标，点击复制对应行文本。 */
export function copyLineGutter(copyLabel: string) {
  return gutter({
    class: 'cm-copy-gutter',
    lineMarker(view, line) {
      const lineNumber = view.state.doc.lineAt(line.from).number
      return new CopyLineMarker(String(lineNumber), copyLabel)
    },
    initialSpacer(view) {
      return new CopyLineMarker('0'.repeat(digitCount(view.state.doc.lines)), copyLabel)
    },
    updateSpacer(spacer, update) {
      const digits = digitCount(update.state.doc.lines)
      return spacer instanceof CopyLineMarker && spacer.display.length === digits
        ? spacer
        : new CopyLineMarker('0'.repeat(digits), copyLabel)
    },
    domEventHandlers: {
      click(view, line, event) {
        const text = view.state.doc.lineAt(line.from).text
        const element = (event.target as HTMLElement | null)?.closest('.cm-copy-gutter-line')

        void copyLineText(text).then(copied => {
          if (!copied || !element) return
          element.classList.add('cm-copy-gutter-copied')
          window.setTimeout(() => element.classList.remove('cm-copy-gutter-copied'), 800)
        })
        return true
      }
    }
  })
}
