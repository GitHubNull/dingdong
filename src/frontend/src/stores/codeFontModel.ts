/**
 * 报文等宽字体模型：默认值、选项、校验与持久化纯函数。
 * 存储位置为 dingdong_settings.ui.codeFont（与语言共用设置对象）。
 */

import { loadStoredSettings, saveStoredSettings } from '@/services/settingsStorage'

export interface CodeFontSettings {
  family: string
  size: number
  lineHeight: number
}

export const DEFAULT_CODE_FONT: CodeFontSettings = {
  family: 'JetBrains Mono, Monaco, Consolas, monospace',
  size: 13,
  lineHeight: 1.4,
}

/** 字体族预设（系统默认选项由界面按语言追加）。 */
export const CODE_FONT_FAMILY_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'JetBrains Mono', value: 'JetBrains Mono, Monaco, Consolas, monospace' },
  { label: 'Monaco', value: 'Monaco, Consolas, monospace' },
  { label: 'Consolas', value: 'Consolas, monospace' },
  { label: 'Courier New', value: '"Courier New", monospace' },
]

export const CODE_FONT_SIZE_MIN = 10
export const CODE_FONT_SIZE_MAX = 24
export const CODE_FONT_LINE_HEIGHT_MIN = 1
export const CODE_FONT_LINE_HEIGHT_MAX = 2

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function sanitizeCodeFont(value: unknown): CodeFontSettings {
  const record = isRecord(value) ? value : {}
  const family =
    typeof record.family === 'string' && record.family.trim()
      ? record.family
      : DEFAULT_CODE_FONT.family
  const size =
    typeof record.size === 'number' && Number.isFinite(record.size)
      ? clamp(Math.round(record.size), CODE_FONT_SIZE_MIN, CODE_FONT_SIZE_MAX)
      : DEFAULT_CODE_FONT.size
  const lineHeight =
    typeof record.lineHeight === 'number' && Number.isFinite(record.lineHeight)
      ? clamp(
          Math.round(record.lineHeight * 10) / 10,
          CODE_FONT_LINE_HEIGHT_MIN,
          CODE_FONT_LINE_HEIGHT_MAX,
        )
      : DEFAULT_CODE_FONT.lineHeight
  return { family, size, lineHeight }
}

export function loadCodeFontSettings(): CodeFontSettings {
  const ui = loadStoredSettings().ui
  return sanitizeCodeFont(isRecord(ui) ? ui.codeFont : undefined)
}

/** 只合并 ui.codeFont，保留 ui.language 及其它设置。 */
export function saveCodeFontSettings(font: CodeFontSettings): void {
  const settings = loadStoredSettings()
  const ui = isRecord(settings.ui) ? settings.ui : {}
  saveStoredSettings({ ...settings, ui: { ...ui, codeFont: sanitizeCodeFont(font) } })
}
