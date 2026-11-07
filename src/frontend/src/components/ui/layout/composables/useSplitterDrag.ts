import { onMounted, onUnmounted, ref, type Ref } from 'vue'

export interface SplitterDragOptions {
  layout: 'horizontal' | 'vertical'
  split: number
  minSize: number
  maxSize?: number
  disabled: boolean
  persistent: boolean
  persistentKey: string
  responsive: boolean
  breakpoint: number
}

export type SplitterEmit = {
  (e: 'update:split', value: number): void
  (e: 'resize-start'): void
  (e: 'resize-end', split: number): void
  (e: 'resize', split: number): void
}

/**
 * Pointer/touch drag, size constraints and localStorage persistence for GSplitter.
 * Kept free of layout-JSX concerns so the SFC only renders styles and classes.
 */
export function useSplitterDrag(
  props: SplitterDragOptions,
  splitterRef: Ref<HTMLElement | undefined>,
  emit: SplitterEmit
) {
  const currentSplit = ref(props.split)
  const isResizing = ref(false)
  const isSmallScreen = ref(false)

  const handleResize = (event: MouseEvent | TouchEvent) => {
    if (!isResizing.value || !splitterRef.value) return

    const rect = splitterRef.value.getBoundingClientRect()
    let percentage: number

    if (props.layout === 'vertical') {
      const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY
      percentage = ((clientY - rect.top) / rect.height) * 100
    } else {
      const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX
      percentage = ((clientX - rect.left) / rect.width) * 100
    }

    // Apply constraints
    const size = props.layout === 'vertical' ? rect.height : rect.width
    const minPercent = (props.minSize / size) * 100
    const maxPercent = props.maxSize ? (props.maxSize / size) * 100 : 100 - minPercent

    percentage = Math.max(minPercent, Math.min(maxPercent, percentage))

    currentSplit.value = percentage
    emit('update:split', percentage)
    emit('resize', percentage)

    saveSplitToStorage(percentage)
  }

  const stopResize = () => {
    if (!isResizing.value) return

    isResizing.value = false

    document.removeEventListener('mousemove', handleResize)
    document.removeEventListener('mouseup', stopResize)
    document.removeEventListener('touchmove', handleResize)
    document.removeEventListener('touchend', stopResize)

    document.body.style.userSelect = ''

    emit('resize-end', currentSplit.value)
  }

  const startResize = (event: MouseEvent | TouchEvent) => {
    if (props.disabled) return

    event.preventDefault()
    isResizing.value = true
    emit('resize-start')

    document.addEventListener('mousemove', handleResize)
    document.addEventListener('mouseup', stopResize)
    document.addEventListener('touchmove', handleResize)
    document.addEventListener('touchend', stopResize)

    // Prevent text selection
    document.body.style.userSelect = 'none'
  }

  const checkScreenSize = () => {
    if (props.responsive) {
      isSmallScreen.value = window.innerWidth < props.breakpoint
    }
  }

  const loadSplitFromStorage = () => {
    if (props.persistent && props.persistentKey) {
      try {
        const stored = localStorage.getItem(props.persistentKey)
        if (stored) {
          return parseFloat(stored)
        }
      } catch (error) {
        console.warn('Failed to load split from localStorage:', error)
      }
    }
    return props.split
  }

  const saveSplitToStorage = (split: number) => {
    if (props.persistent && props.persistentKey) {
      try {
        localStorage.setItem(props.persistentKey, split.toString())
      } catch (error) {
        console.warn('Failed to save split to localStorage:', error)
      }
    }
  }

  onMounted(() => {
    currentSplit.value = loadSplitFromStorage()

    if (props.responsive) {
      checkScreenSize()
      window.addEventListener('resize', checkScreenSize)
    }
  })

  onUnmounted(() => {
    document.removeEventListener('mousemove', handleResize)
    document.removeEventListener('mouseup', stopResize)
    document.removeEventListener('touchmove', handleResize)
    document.removeEventListener('touchend', stopResize)

    if (props.responsive) {
      window.removeEventListener('resize', checkScreenSize)
    }
  })

  return {
    currentSplit,
    isResizing,
    isSmallScreen,
    startResize,
    stopResize
  }
}
