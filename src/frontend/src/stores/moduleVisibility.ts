/**
 * 模块入口显隐（当前仅会话管理，存于 config/ui.yaml 的 showSessionEntry）。
 * 隐藏时工具栏/卡片过滤该入口，任何仍尝试进入的路径（快捷键等）经导航守卫降级到抓包页。
 */

import { ref } from 'vue'

import { navigationStore } from './navigation'

const sessionEntryVisible = ref(true)

navigationStore.setModuleGuard((name) =>
  name === 'session' && !sessionEntryVisible.value ? 'proxy' : name
)

function setSessionEntryVisible(visible: boolean): void {
  sessionEntryVisible.value = visible
  // 隐藏瞬间正停留在会话页：直接回退卡片（不清 activePluginTab，避免打断插件工作区）
  if (!visible && navigationStore.currentMenu.value === 'session') {
    navigationStore.currentMenu.value = 'proxy'
  }
}

export const moduleVisibility = {
  sessionEntryVisible,
  setSessionEntryVisible
}

export { setSessionEntryVisible }
