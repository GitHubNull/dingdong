/**
 * 快捷键组合键的归一化与转换工具。
 *
 * 存储 canonical 格式：修饰键按 Ctrl < Alt < Shift < Meta 固定顺序，主键大写，
 * 例如 "Ctrl+1"、"Ctrl+Shift+I"、"Alt+3"、"F9"。
 * macOS 上 Cmd 键归一为逻辑 Ctrl 存储，显示层再转回 ⌘ 展示。
 * 转系统全局热键时经 toPluginShortcut 输出 tauri-plugin-global-shortcut 的
 * "CmdOrControl+Shift+KeyI" 风格 code 名称。
 */

/** 任何场景都不可绑定的键（Esc/Tab 被弹窗与焦点导航使用）。 */
export const RESERVED_KEYS = new Set(['Escape', 'Tab'])

/** 无 Ctrl/Alt/Meta 修饰时仍可绑定的主键：F1~F24、字母、数字。 */
const BARE_KEY_PATTERN = /^(?:F(?:[1-9]|1[0-9]|2[0-4])|[A-Z0-9])$/

const MODIFIER_CODE_PATTERN = /^(?:Control|Shift|Alt|Meta)(?:Left|Right)$/

/** event.code → 主键 的标点与功能键映射。 */
const CODE_KEY_MAP: Record<string, string> = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
}

/** 主键 → 全局热键插件的 Code 名称映射（F 键与字母/数字另行推导）。 */
const KEY_CODE_NAME_MAP: Record<string, string> = {
  '-': 'Minus',
  '=': 'Equal',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  ';': 'Semicolon',
  "'": 'Quote',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  '`': 'Backquote',
  Space: 'Space',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Up: 'ArrowUp',
  Down: 'ArrowDown',
  Left: 'ArrowLeft',
  Right: 'ArrowRight',
}

/** 特殊键 canonical 名称的大写查找表（canonicalKey 大写化后匹配用）。 */
const UPPERCASE_SPECIAL_KEY_MAP: Record<string, string> = Object.fromEntries(
  Object.keys(KEY_CODE_NAME_MAP)
    .filter((key) => key.length > 1)
    .map((key) => [key.toUpperCase(), key]),
)

export interface ComboParts {
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  key: string
}

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /mac/i.test(navigator.platform ?? '')
}

function keyFromCode(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1]
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) return digit[1]
  if (/^F(?:[1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  const numpad = /^Numpad([0-9])$/.exec(code)
  if (numpad) return `Num${numpad[1]}`
  return CODE_KEY_MAP[code] ?? null
}

function canonicalKey(raw: string): string | null {
  const key = raw.toUpperCase()
  const numpad = /^NUM([0-9])$/.exec(key)
  if (numpad) return `Num${numpad[1]}`
  if (key.length === 1 || BARE_KEY_PATTERN.test(key)) {
    return key
  }
  return UPPERCASE_SPECIAL_KEY_MAP[key] ?? null
}

/**
 * 由 KeyboardEvent 生成 canonical 组合；纯修饰键、保留键、未知键返回 null。
 * macOS 上 Cmd（metaKey）与物理 Ctrl 都归一为逻辑 Ctrl。
 */
export function eventToCombo(
  event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
  isMac = isMacPlatform(),
): string | null {
  if (MODIFIER_CODE_PATTERN.test(event.code)) return null
  const key = keyFromCode(event.code)
  if (!key || RESERVED_KEYS.has(key)) return null
  return buildCombo({
    ctrl: isMac ? event.metaKey || event.ctrlKey : event.ctrlKey,
    alt: event.altKey,
    shift: event.shiftKey,
    meta: isMac ? false : event.metaKey,
    key,
  })
}

function buildCombo(parts: ComboParts): string {
  const tokens: string[] = []
  if (parts.ctrl) tokens.push('Ctrl')
  if (parts.alt) tokens.push('Alt')
  if (parts.shift) tokens.push('Shift')
  if (parts.meta) tokens.push('Meta')
  tokens.push(parts.key)
  return tokens.join('+')
}

/** 拆分 canonical 组合；非法格式返回 null。 */
export function splitCombo(combo: string): ComboParts | null {
  const tokens = combo
    .split('+')
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
  if (tokens.length === 0) return null
  const key = canonicalKey(tokens[tokens.length - 1])
  if (!key) return null
  const parts: ComboParts = { ctrl: false, alt: false, shift: false, meta: false, key }
  for (const token of tokens.slice(0, -1)) {
    const name = token.toLowerCase()
    if (name === 'ctrl' || name === 'control') {
      parts.ctrl = true
    } else if (name === 'alt' || name === 'option') {
      parts.alt = true
    } else if (name === 'shift') {
      parts.shift = true
    } else if (name === 'meta' || name === 'cmd' || name === 'super') {
      parts.meta = true
    } else {
      return null
    }
  }
  return parts
}

/**
 * 校验并归一化组合：规范化修饰键顺序、拒绝保留键与重复修饰键，
 * 并要求无 Ctrl/Alt/Meta 时只能绑定 F 键/字母/数字（防止裸 Delete/空格等
 * 与核心交互冲突）。合法返回 canonical 字符串，否则 null。
 */
export function validateCombo(input: string): string | null {
  const parts = splitCombo(input)
  if (!parts) return null
  if (!parts.ctrl && !parts.alt && !parts.meta && !BARE_KEY_PATTERN.test(parts.key)) {
    return null
  }
  return buildCombo(parts)
}

/** 组合是否含 Ctrl/Alt/Meta 任一强修饰键（编辑态放行判断用）。 */
export function comboHasStrongModifier(combo: string): boolean {
  const parts = splitCombo(combo)
  return parts ? parts.ctrl || parts.alt || parts.meta : false
}

/**
 * 转为 tauri-plugin-global-shortcut 接受的 "CmdOrControl+Shift+KeyI" 格式；
 * 非法组合返回 null。
 */
export function toPluginShortcut(combo: string): string | null {
  const parts = splitCombo(combo)
  if (!parts) return null
  const tokens: string[] = []
  if (parts.ctrl) tokens.push('CmdOrControl')
  if (parts.alt) tokens.push('Alt')
  if (parts.shift) tokens.push('Shift')
  if (parts.meta) tokens.push('Super')
  const letter = /^([A-Z])$/.exec(parts.key)
  if (letter) {
    tokens.push(`Key${letter[1]}`)
  } else if (/^[0-9]$/.test(parts.key)) {
    tokens.push(`Digit${parts.key}`)
  } else if (/^Num([0-9])$/.test(parts.key)) {
    tokens.push(`Numpad${parts.key.slice(3)}`)
  } else {
    tokens.push(KEY_CODE_NAME_MAP[parts.key] ?? parts.key)
  }
  return tokens.join('+')
}

/** 展示层格式化：macOS 将逻辑 Ctrl 显示为 ⌘，其余平台原样展示。 */
export function displayCombo(combo: string, isMac = isMacPlatform()): string {
  if (!isMac) return combo
  const parts = splitCombo(combo)
  if (!parts) return combo
  const tokens: string[] = []
  if (parts.ctrl) tokens.push('⌘')
  if (parts.alt) tokens.push('⌥')
  if (parts.shift) tokens.push('⇧')
  if (parts.meta) tokens.push('⊞')
  tokens.push(parts.key)
  return tokens.join('')
}

/**
 * 目标是否处于文本编辑态（输入框/文本域/下拉/可编辑元素）。
 * 分发器据此跳过无强修饰键的组合，避免干扰正常输入。
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}
