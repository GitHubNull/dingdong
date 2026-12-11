/**
 * 高亮运行时开关组（报文语法高亮 + 列表方法/状态码高亮）。
 * 权威源为后端 config/ui.yaml 对应字段；本模块是运行时单例：
 * 启动 bootstrap、设置页保存与设置包导入都经 apply* 应用。
 */

import { ref } from 'vue'

export const syntaxHighlightEnabled = ref(true)
export const methodHighlightEnabled = ref(true)
export const statusCodeHighlightEnabled = ref(true)

/** 应用开关到运行时（不持久化；缺省/异常值按默认开启处理）。 */
export function applySyntaxHighlight(value: unknown): void {
  syntaxHighlightEnabled.value = value !== false
}

export function applyMethodHighlight(value: unknown): void {
  methodHighlightEnabled.value = value !== false
}

export function applyStatusCodeHighlight(value: unknown): void {
  statusCodeHighlightEnabled.value = value !== false
}
