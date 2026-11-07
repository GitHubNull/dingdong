import { computed, ref } from 'vue'

const openCount = ref(0)

/** GModal 的 Esc 监听在 document 上；内层弹窗打开时外层须关闭 closeOnEscape。 */
export function useNestedModalGuard() {
  const nestedOpen = computed(() => openCount.value > 0)

  function open(): void {
    openCount.value += 1
  }

  function close(): void {
    openCount.value = Math.max(0, openCount.value - 1)
  }

  return { nestedOpen, open, close }
}
