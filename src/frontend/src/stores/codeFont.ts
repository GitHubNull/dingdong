/**
 * 报文等宽字体全局 store（模块级单例）：
 * 设置页修改后立即写回 dingdong_settings.ui.codeFont；
 * 各报文面板挂载时经 snapshotCodeFont 取初始值，面板内工具栏弹窗只改本地临时字体。
 */

import { reactive } from 'vue'

import {
  DEFAULT_CODE_FONT,
  loadCodeFontSettings,
  sanitizeCodeFont,
  saveCodeFontSettings,
  type CodeFontSettings,
} from './codeFontModel'

export const codeFontSettings = reactive<CodeFontSettings>(loadCodeFontSettings())

export function snapshotCodeFont(): CodeFontSettings {
  return { ...codeFontSettings }
}

export function setCodeFont(patch: Partial<CodeFontSettings>): void {
  Object.assign(codeFontSettings, sanitizeCodeFont({ ...codeFontSettings, ...patch }))
  saveCodeFontSettings(codeFontSettings)
}

export function resetCodeFont(): void {
  Object.assign(codeFontSettings, DEFAULT_CODE_FONT)
  saveCodeFontSettings(codeFontSettings)
}
