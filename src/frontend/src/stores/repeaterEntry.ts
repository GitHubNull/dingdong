/**
 * 发送到重放器的跨组件信号：待定位条目 id 与自动跳转开关的运行时镜像
 * （持久化在 config/ui.yaml 的 repeaterAutoJump，启动 bootstrap 与设置页保存时刷新）；
 * 入口闪烁走通用的 stores/moduleFlash。
 */

import { ref } from 'vue'

const autoJumpAfterSend = ref(false)
/** 自动跳转开启时待定位的重放条目 id，由重放模块消费。 */
const pendingFocusId = ref<string | null>(null)

function setAutoJumpAfterSend(value: boolean): void {
  autoJumpAfterSend.value = value
}

function notifySentToRepeater(focusId: string): void {
  if (autoJumpAfterSend.value) {
    pendingFocusId.value = focusId
  }
}

function consumeFocus(id: string): void {
  if (pendingFocusId.value === id) {
    pendingFocusId.value = null
  }
}

export const repeaterEntry = {
  autoJumpAfterSend,
  pendingFocusId,
  setAutoJumpAfterSend,
  notifySentToRepeater,
  consumeFocus
}
