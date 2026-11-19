import { reactive } from 'vue'

/** 插件 action 返回值 `data.ddDialog` 指令：宿主据其打开插件弹窗。 */
export interface PluginDialogDirective {
  title?: string
  width?: number | string
  height?: number | string
  /** 去重键；多开场景下区分不同弹窗，缺省用 actionId。 */
  key?: string
}

export interface PluginDialogInit {
  pluginId: string
  pluginName: string
  actionId: string
  actionTitle: string
  requestIds: number[]
  directive: PluginDialogDirective
}

interface PluginDialogState extends PluginDialogInit {
  open: boolean
  /** 每次自增，弹窗组件据此强制重挂 iframe 并重发握手。 */
  seq: number
}

const state = reactive<{ current: PluginDialogState | null }>({ current: null })
let seq = 0

export function openPluginDialog(init: PluginDialogInit): void {
  state.current = { ...init, open: true, seq: ++seq }
}

export function closePluginDialog(): void {
  if (state.current) state.current.open = false
}

export function usePluginDialog() {
  return state
}
