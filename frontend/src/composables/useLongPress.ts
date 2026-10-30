import { getCurrentInstance, onBeforeUnmount, ref } from 'vue'

export interface LongPressOptions {
  duration?: number
  moveTolerance?: number
}

/**
 * 指针长按识别：按住超过 duration 触发回调，并吞掉随后的 click。
 */
export function useLongPress(onLongPress: () => void, options: LongPressOptions = {}) {
  const duration = options.duration ?? 500
  const moveTolerance = options.moveTolerance ?? 8
  const pressed = ref(false)

  let timer: ReturnType<typeof setTimeout> | null = null
  let startX = 0
  let startY = 0
  let activePointer: number | null = null
  let longPressed = false

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const release = () => {
    clearTimer()
    pressed.value = false
    activePointer = null
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    clearTimer()
    longPressed = false
    pressed.value = true
    startX = event.clientX
    startY = event.clientY
    activePointer = event.pointerId
    timer = setTimeout(() => {
      timer = null
      longPressed = true
      pressed.value = false
      onLongPress()
    }, duration)
  }

  const onPointerMove = (event: PointerEvent) => {
    if (activePointer === null || event.pointerId !== activePointer) return
    const distance = Math.hypot(event.clientX - startX, event.clientY - startY)
    if (distance > moveTolerance) release()
  }

  const onPointerUp = () => release()

  const onPointerLeave = () => release()

  const onPointerCancel = () => release()

  /** 长按已触发时返回并消费 true，调用方据此跳过 click 行为。 */
  const consumeClick = (): boolean => {
    if (!longPressed) return false
    longPressed = false
    return true
  }

  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      clearTimer()
    })
  }

  return {
    pressed,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    consumeClick
  }
}
