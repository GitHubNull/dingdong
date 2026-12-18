/**
 * 模块入口显隐（会话管理存于 config/ui.yaml 的 showSessionEntry，
 * 权限测试存于 showAuthzEntry，默认不显示）。
 * 隐藏时工具栏/卡片过滤该入口，任何仍尝试进入的路径（快捷键等）经导航守卫降级到抓包页。
 */

import { ref } from 'vue'

import { navigationStore } from './navigation'
import type { MainModule } from './navigation'

const sessionEntryVisible = ref(true)
const authzEntryVisible = ref(false)
const pipelineEntryVisible = ref(false)

const hiddenModules: Array<[MainModule, typeof sessionEntryVisible]> = [
  ['session', sessionEntryVisible],
  ['authz', authzEntryVisible],
  ['pipeline', pipelineEntryVisible]
]

function visibleOf(name: MainModule): boolean {
  const entry = hiddenModules.find(([module]) => module === name)
  return entry ? entry[1].value : true
}

navigationStore.setModuleGuard((name) => (visibleOf(name) ? name : 'proxy'))

function setSessionEntryVisible(visible: boolean): void {
  sessionEntryVisible.value = visible
  // 隐藏瞬间正停留在会话页：直接回退卡片（不清 activePluginTab，避免打断插件工作区）
  if (!visible && navigationStore.currentMenu.value === 'session') {
    navigationStore.currentMenu.value = 'proxy'
  }
}

function setAuthzEntryVisible(visible: boolean): void {
  authzEntryVisible.value = visible
  if (!visible && navigationStore.currentMenu.value === 'authz') {
    navigationStore.currentMenu.value = 'proxy'
  }
}

function setPipelineEntryVisible(visible: boolean): void {
  pipelineEntryVisible.value = visible
  if (!visible && navigationStore.currentMenu.value === 'pipeline') {
    navigationStore.currentMenu.value = 'proxy'
  }
}

export const moduleVisibility = {
  sessionEntryVisible,
  authzEntryVisible,
  pipelineEntryVisible,
  visibleOf,
  setSessionEntryVisible,
  setAuthzEntryVisible,
  setPipelineEntryVisible
}

export { setSessionEntryVisible, setAuthzEntryVisible, setPipelineEntryVisible }
