import { onUnmounted } from 'vue'

/**
 * Long-press repeat controller for stepper buttons.
 * First action fires after `delay`, subsequent actions every `interval` ms.
 */
export function useRepeatAction(delay = 500, interval = 100) {
  let timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval> | undefined

  const stopRepeat = () => {
    if (timer) {
      clearTimeout(timer)
      clearInterval(timer)
      timer = undefined
    }
  }

  const startRepeat = (action: () => void) => {
    stopRepeat()

    timer = setTimeout(() => {
      timer = setInterval(action, interval)
    }, delay)
  }

  onUnmounted(stopRepeat)

  return {
    startRepeat,
    stopRepeat
  }
}
