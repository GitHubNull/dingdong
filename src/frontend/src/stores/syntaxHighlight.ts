/**
 * 报文语法高亮运行时开关。权威源为后端 config/ui.yaml 的 syntaxHighlight 字段；
 * 本模块是运行时单例：启动 bootstrap、设置页保存与设置包导入都经 applySyntaxHighlight 应用。
 */

import { ref } from 'vue'

export const syntaxHighlightEnabled = ref(true)

/** 应用开关到运行时（不持久化；缺省/异常值按默认开启处理）。 */
export function applySyntaxHighlight(value: unknown): void {
  syntaxHighlightEnabled.value = value !== false
}
