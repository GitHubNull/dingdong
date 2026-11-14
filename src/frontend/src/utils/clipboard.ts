/**
 * 复制文本到剪贴板。
 * WebKitGTK 在非安全上下文、窗口未聚焦或权限受限时会拒绝异步 Clipboard API，
 * 此时回退到 execCommand('copy')（必须在用户手势内调用）。返回是否复制成功。
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text)
      return true
    } catch {
      // 继续尝试旧接口
    }
  }
  return copyTextLegacy(text)
}

function copyTextLegacy(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-1000px'
    textarea.style.left = '-1000px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    textarea.setSelectionRange(0, textarea.value.length)
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}
