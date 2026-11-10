import { register, unregister, unregisterAll } from '@tauri-apps/plugin-global-shortcut'

import { toPluginShortcut } from '@/utils/shortcutCombo'

/**
 * 系统全局热键的薄封装：组合键经 toPluginShortcut 转换后调用官方插件 JS API。
 * 浏览器调试桥等无 Tauri 环境下降级为不支持（注册返回 false，不做任何 invoke）。
 */

/** 当前环境是否支持系统全局热键（以 __TAURI_INTERNALS__ 判断，同 adapterFactory 口径）。 */
export function isGlobalShortcutSupported(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
}

/**
 * 注册全局热键；仅组合键按下（Pressed）时回调 onPressed，忽略 Released 防双触发。
 * 返回是否真正发起注册（组合非法或环境不支持返回 false）；组合被其他应用占用时
 * 会抛错，由调用方捕获记录。
 */
export async function registerGlobalShortcut(
  combo: string,
  onPressed: () => void,
): Promise<boolean> {
  const shortcut = toPluginShortcut(combo)
  if (!shortcut || !isGlobalShortcutSupported()) return false
  await register(shortcut, (event) => {
    if (event.state === 'Pressed') onPressed()
  })
  return true
}

/** 注销全局热键；组合非法或环境不支持时静默返回。 */
export async function unregisterGlobalShortcut(combo: string): Promise<void> {
  const shortcut = toPluginShortcut(combo)
  if (!shortcut || !isGlobalShortcutSupported()) return
  await unregister(shortcut)
}

/** 注销本应用注册的全部全局热键（应用退出清理用）。 */
export async function unregisterAllGlobalShortcuts(): Promise<void> {
  if (!isGlobalShortcutSupported()) return
  await unregisterAll()
}
