import { ref } from 'vue'

export interface RowMenuItem {
  label: string
  disabled?: boolean
  onClick: () => void
}

/** 行右键菜单状态：show(event) 打开（菜单项由调用方经 RowContextMenu 的 items 传入），close 关闭。 */
export function useRowContextMenu() {
  const open = ref(false)
  const x = ref(0)
  const y = ref(0)

  function show(event: MouseEvent): void {
    event.preventDefault()
    event.stopPropagation()
    x.value = event.clientX
    y.value = event.clientY
    open.value = true
  }

  function close(): void {
    open.value = false
  }

  return { open, x, y, show, close }
}
