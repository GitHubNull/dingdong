export interface DeleteLineResult {
  text: string
  caret: number
}

/**
 * 删除选区覆盖的所有整行（无选区时删除光标所在整行，含行尾换行）。
 * 末行无换行时连同前一行的换行一起删除，避免留下空行。
 */
export function deleteLineAt(text: string, selectionStart: number, selectionEnd: number): DeleteLineResult {
  if (text.length === 0) return { text: '', caret: 0 }

  const start = Math.max(0, Math.min(selectionStart, selectionEnd))
  const rawEnd = Math.min(text.length, Math.max(selectionStart, selectionEnd))

  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  // 选区恰好结束在下一行行首时，不应连带删除下一行
  const end = rawEnd > start && rawEnd > 0 && text[rawEnd - 1] === '\n' ? rawEnd - 1 : rawEnd
  let lineEnd = text.indexOf('\n', end)
  if (lineEnd === -1) lineEnd = text.length

  let removeStart = lineStart
  let removeEnd = lineEnd
  if (lineEnd < text.length) {
    removeEnd = lineEnd + 1
  } else if (lineStart > 0) {
    removeStart = lineStart - 1
  }

  const nextText = text.slice(0, removeStart) + text.slice(removeEnd)
  return { text: nextText, caret: Math.min(removeStart, nextText.length) }
}

export function isDeleteLineShortcut(event: KeyboardEvent): boolean {
  const hasModifier = event.ctrlKey === true || event.metaKey === true
  return hasModifier &&
    event.altKey !== true &&
    event.shiftKey !== true &&
    event.key.toLowerCase() === 'd'
}
