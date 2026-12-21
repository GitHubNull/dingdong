import { nextTick, type Ref } from 'vue'

interface NavigableOption {
  disabled?: boolean
}

interface SelectKeyboardOptions<T extends NavigableOption> {
  options: () => readonly T[]
  isOpen: Ref<boolean>
  activeIndex: Ref<number>
  openPanel: () => void
  closePanel: () => void
  selectActive: () => void
  scrollActiveIntoView: () => void
}

function nextEnabledIndex<T extends NavigableOption>(options: readonly T[], current: number, delta: number): number {
  const count = options.length
  if (count === 0) return -1
  let index = current
  for (let step = 0; step < count; step++) {
    index = (index + delta + count) % count
    if (!options[index].disabled) return index
  }
  return -1
}

function edgeEnabledIndex<T extends NavigableOption>(options: readonly T[], fromEnd: boolean): number {
  const count = options.length
  for (let step = 0; step < count; step++) {
    const index = fromEnd ? count - 1 - step : step
    if (!options[index].disabled) return index
  }
  return -1
}

export function useSelectKeyboard<T extends NavigableOption>(ctx: SelectKeyboardOptions<T>) {
  function setActive(index: number): void {
    if (index < 0) return
    ctx.activeIndex.value = index
    nextTick(ctx.scrollActiveIntoView)
  }

  function handleKeydown(event: KeyboardEvent): void {
    const key = event.key
    if (!ctx.isOpen.value) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
        event.preventDefault()
        ctx.openPanel()
      }
      return
    }
    switch (key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive(nextEnabledIndex(ctx.options(), ctx.activeIndex.value, 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive(nextEnabledIndex(ctx.options(), ctx.activeIndex.value, -1))
        break
      case 'Home':
        event.preventDefault()
        setActive(edgeEnabledIndex(ctx.options(), false))
        break
      case 'End':
        event.preventDefault()
        setActive(edgeEnabledIndex(ctx.options(), true))
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        ctx.selectActive()
        break
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        ctx.closePanel()
        break
      case 'Tab':
        ctx.closePanel()
        break
    }
  }

  return { handleKeydown }
}
