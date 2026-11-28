/**
 * 报文等宽字体全局 store（模块级单例）：
 * bootstrap 时经 applyLoadedCodeFont 应用后端 config/ui.yaml；
 * 设置页保存成功后同样调用它更新运行时值。
 * 各报文面板挂载时经 snapshotCodeFont 取初始值，面板内工具栏弹窗只改本地临时字体。
 */

import { reactive } from 'vue'

import {
  DEFAULT_CODE_FONT,
  sanitizeCodeFont,
  type CodeFontSettings,
} from './codeFontModel'

export const codeFontSettings = reactive<CodeFontSettings>({ ...DEFAULT_CODE_FONT })

export function snapshotCodeFont(): CodeFontSettings {
  return { ...codeFontSettings }
}

/** 应用从后端读回的字体设置（非法字段回退默认值）。 */
export function applyLoadedCodeFont(font: unknown): void {
  Object.assign(codeFontSettings, sanitizeCodeFont(font))
}

/** 仅更新运行时值；持久化由设置页经 save_ui_settings 完成。 */
export function setCodeFont(patch: Partial<CodeFontSettings>): void {
  Object.assign(codeFontSettings, sanitizeCodeFont({ ...codeFontSettings, ...patch }))
}

export function resetCodeFont(): void {
  Object.assign(codeFontSettings, DEFAULT_CODE_FONT)
}