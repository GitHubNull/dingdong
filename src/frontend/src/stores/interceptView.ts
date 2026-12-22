import { ref } from 'vue'

/** 拦截队列跨模块切换保留的当前选中条目 id（仅内存）。 */
const selectedRequestId = ref<string | null>(null)

export const interceptViewStore = {
  selectedRequestId
}
