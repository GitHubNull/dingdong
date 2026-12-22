/**
 * 系统 WebView 原生右键菜单运行时开关。
 * 权威源为后端 config/ui.yaml 的 nativeContextMenu（默认 false 禁用）；
 * 启动 bootstrap、设置页保存与设置包导入都经 applyNativeContextMenu 应用。
 */

import { ref } from 'vue'

export const nativeContextMenuEnabled = ref(false)

/** 应用开关到运行时（不持久化；仅显式 true 放行原生菜单）。 */
export function applyNativeContextMenu(value: unknown): void {
  nativeContextMenuEnabled.value = value === true
}

let guardInstalled = false

/**
 * 全局拦截原生右键菜单：默认禁用时在 capture 阶段 preventDefault，
 * 不阻断传播，各组件自绘的右键菜单不受影响。
 */
export function installNativeContextMenuGuard(): void {
  if (guardInstalled) return
  guardInstalled = true
  window.addEventListener(
    'contextmenu',
    (event) => {
      if (!nativeContextMenuEnabled.value) event.preventDefault()
    },
    true
  )
}
