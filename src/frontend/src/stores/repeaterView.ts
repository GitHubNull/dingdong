import { ref } from 'vue'

/** 重放目标勾选集合（跨模块切换保留，用于行高亮与历史列表作用域；仅内存）。 */
const selectedOriginalIds = ref<Set<string>>(new Set())

export const repeaterViewStore = {
  selectedOriginalIds
}
