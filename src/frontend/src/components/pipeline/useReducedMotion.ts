/** prefers-reduced-motion 探测：为真时停用循环动画，仅保留静态高亮渐隐。 */

import { onMounted, onUnmounted, ref } from 'vue'

export function useReducedMotion() {
  const reduced = ref(false)
  let media: MediaQueryList | null = null

  const update = (): void => {
    reduced.value = media?.matches ?? false
  }

  onMounted(() => {
    media = window.matchMedia('(prefers-reduced-motion: reduce)')
    update()
    media.addEventListener('change', update)
  })

  onUnmounted(() => {
    media?.removeEventListener('change', update)
    media = null
  })

  return reduced
}
