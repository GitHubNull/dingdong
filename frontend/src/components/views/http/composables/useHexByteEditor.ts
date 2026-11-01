import { nextTick, onBeforeUnmount, ref } from 'vue'
import { HEX_BYTES_PER_LINE } from './useHexDump'
import type { CellMetric } from './hexMetrics'

interface EditingByte {
  offset: number
  lineOffset: number
  left: number
  width: number
  text: string
  replaceOnNextDigit: boolean
}

interface UseHexByteEditorOptions {
  editable: () => boolean
  bytes: () => Uint8Array
  columnMetrics: () => CellMetric[]
  contentElement: () => HTMLElement | null | undefined
  byteAtPointer: (event: MouseEvent | PointerEvent, element: HTMLElement) => number | null
  onUpdate: (bytes: Uint8Array) => void
}

export function useHexByteEditor(options: UseHexByteEditorOptions) {
  const editingByte = ref<EditingByte | null>(null)

  async function beginByteEdit(event: MouseEvent) {
    if (!options.editable() || editingByte.value) return
    const element = event.currentTarget as HTMLElement
    const offset = options.byteAtPointer(event, element)
    if (offset === null || offset >= options.bytes().length) return
    const lineOffset = Math.floor(offset / HEX_BYTES_PER_LINE) * HEX_BYTES_PER_LINE
    const metric = options.columnMetrics()[offset - lineOffset]
    if (!metric) return
    editingByte.value = {
      offset,
      lineOffset,
      left: metric.left,
      width: metric.width,
      text: options.bytes()[offset].toString(16).padStart(2, '0').toUpperCase(),
      replaceOnNextDigit: true
    }
    document.addEventListener('keydown', handleEditingKeydown, true)
    document.addEventListener('pointerdown', handleOutsidePointer, true)
    event.preventDefault()
    await nextTick()
    window.setTimeout(() => {
      const input = options.contentElement()?.querySelector<HTMLInputElement>('.byte-editor-input')
      if (!input) return
      input.focus()
      input.setSelectionRange(0, input.value.length)
    }, 60)
  }

  function sanitizeEditingByte() {
    if (!editingByte.value) return
    editingByte.value.text = editingByte.value.text
      .replace(/[^0-9a-f]/gi, '')
      .slice(0, 2)
      .toUpperCase()
    editingByte.value.replaceOnNextDigit = false
  }

  function handleEditingKeydown(event: KeyboardEvent) {
    const edit = editingByte.value
    if (!edit) return
    if (event.target instanceof HTMLElement && event.target.classList.contains('byte-editor-input')) {
      return
    }
    if (/^[0-9a-f]$/i.test(event.key)) {
      event.preventDefault()
      edit.text = (edit.replaceOnNextDigit ? '' : edit.text) + event.key.toUpperCase()
      edit.text = edit.text.slice(-2)
      edit.replaceOnNextDigit = false
      return
    }
    if (event.key === 'Backspace') {
      event.preventDefault()
      edit.text = edit.text.slice(0, -1)
      edit.replaceOnNextDigit = false
      return
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      commitEditingByte()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      cancelEditingByte()
    }
  }

  function handleOutsidePointer(event: PointerEvent) {
    if (!(event.target instanceof HTMLElement) || !event.target.closest('.byte-editor')) {
      commitEditingByte()
    }
  }

  function stopEditing() {
    editingByte.value = null
    document.removeEventListener('keydown', handleEditingKeydown, true)
    document.removeEventListener('pointerdown', handleOutsidePointer, true)
  }

  function cancelEditingByte() {
    stopEditing()
  }

  function commitEditingByte() {
    const edit = editingByte.value
    stopEditing()
    if (!edit || !/^[0-9a-f]{1,2}$/i.test(edit.text)) return
    const bytes = options.bytes().slice()
    if (edit.offset >= bytes.length) return
    const value = Number.parseInt(edit.text, 16)
    if (bytes[edit.offset] === value) return
    bytes[edit.offset] = value
    options.onUpdate(bytes)
  }

  onBeforeUnmount(() => {
    document.removeEventListener('keydown', handleEditingKeydown, true)
    document.removeEventListener('pointerdown', handleOutsidePointer, true)
  })

  return {
    editingByte,
    beginByteEdit,
    sanitizeEditingByte,
    cancelEditingByte,
    commitEditingByte,
    resetEditingByte: cancelEditingByte
  }
}
