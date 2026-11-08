export interface DownloadTextOptions {
  content: string
  filename: string
  mime?: string
  attachToBody?: boolean
}

export function useMessageTransfer() {
  async function copyText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text)
  }

  function downloadText({
    content,
    filename,
    mime = 'text/plain',
    attachToBody = false
  }: DownloadTextOptions): void {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    if (attachToBody) document.body.appendChild(anchor)
    try {
      anchor.click()
    } finally {
      try {
        if (attachToBody) document.body.removeChild(anchor)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
  }

  return { copyText, downloadText }
}
