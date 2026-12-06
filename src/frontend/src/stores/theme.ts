/**
 * 界面主题（亮色/暗夜）。权威源为后端 config/ui.yaml 的 theme 字段；
 * 本模块是运行时单例：顶栏切换按钮与设置页读写同一 ref。
 * localStorage 提示位仅供 index.html 内联脚本在 IPC 就绪前消除首帧闪烁，不作权威源。
 */

import { ref } from 'vue'

import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import type { ThemeMode } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

const THEME_HINT_KEY = 'dingdong.theme-hint.v1'

export const theme = ref<ThemeMode>('light')

export function normalizeTheme(value: unknown): ThemeMode {
  return value === 'dark' ? 'dark' : 'light'
}

/** 应用主题到文档根并写提示位；不持久化（持久化走 setTheme 或设置页保存）。 */
export function applyTheme(mode: ThemeMode): void {
  theme.value = mode
  document.documentElement.dataset.theme = mode
  try {
    localStorage.setItem(THEME_HINT_KEY, mode)
  } catch {
    // 隐私模式等 localStorage 不可用场景静默跳过，ui.yaml 仍是权威源
  }
}

/** 顶栏切换入口：立即应用并整份持久化到 ui.yaml，失败回退。 */
export async function setTheme(next: ThemeMode): Promise<void> {
  const prev = theme.value
  if (next === prev) return
  applyTheme(next)
  try {
    const settings = await ipcApiService.getUiSettings()
    await ipcApiService.saveUiSettings({ ...settings, theme: next })
  } catch (error) {
    applyTheme(prev)
    const message = error instanceof Error ? error.message : String(error)
    toast.error(i18n.global.t('layout.theme.saveFailed', { message }))
  }
}
