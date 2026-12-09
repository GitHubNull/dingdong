/**
 * 报文等宽字体模型：默认值、选项与校验纯函数。
 * 持久化由后端 config/ui.yaml 负责（经设置通信层读写）。
 */

export interface CodeFontSettings {
  family: string
  size: number
  lineHeight: number
}

/** 内置默认报文等宽字体栈（Sarasa Mono SC Web 由 fonts.css @font-face 注册）。 */
export const DEFAULT_CODE_FONT_FAMILY =
  'Sarasa Mono SC Web, Sarasa Mono SC, JetBrains Mono, Monaco, Consolas, monospace'

export const DEFAULT_CODE_FONT: CodeFontSettings = {
  family: DEFAULT_CODE_FONT_FAMILY,
  size: 13,
  lineHeight: 1.4,
}

/** 字体族预设（系统默认选项由界面按语言追加）。 */
export const CODE_FONT_FAMILY_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Sarasa Mono SC（内置）', value: DEFAULT_CODE_FONT_FAMILY },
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
