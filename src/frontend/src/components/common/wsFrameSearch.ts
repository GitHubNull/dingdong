/** WebSocket 帧详情文本搜索：按行返回匹配位置（line 1 基、column 0 基、start/end 为含换行的全局偏移）。 */
export interface WsSearchOptions {
  regex: boolean
  caseSensitive: boolean
  wholeWord: boolean
}

export interface WsSearchMatch {
  start: number
  end: number
  line: number
  column: number
}

export interface WsSearchState {
  query: string
  options: WsSearchOptions
  matches: WsSearchMatch[]
  activeIndex: number
}

export const DEFAULT_WS_SEARCH_OPTIONS: WsSearchOptions = {
  regex: false,
  caseSensitive: false,
  wholeWord: false
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_]/.test(ch)
}

export function searchWsLines(
  lines: string[],
  query: string,
  options: WsSearchOptions
): WsSearchMatch[] {
  if (!query) return []
  const source = options.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let pattern: RegExp
  try {
    pattern = new RegExp(source, options.caseSensitive ? 'g' : 'gi')
  } catch {
    return []
  }
  const matches: WsSearchMatch[] = []
  let offset = 0
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]
    pattern.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = pattern.exec(text)) !== null) {
      if (m[0] === '') {
        pattern.lastIndex++
        continue
      }
      const col = m.index
      const endCol = col + m[0].length
      if (options.wholeWord && (isWordChar(text[col - 1]) || isWordChar(text[endCol]))) continue
      matches.push({ start: offset + col, end: offset + endCol, line: i + 1, column: col })
    }
    offset += text.length + 1
  }
  return matches
}

export function activeWsMatch(state: WsSearchState): WsSearchMatch | null {
  if (state.activeIndex < 0 || state.activeIndex >= state.matches.length) return null
  return state.matches[state.activeIndex]
}

export function nextWsMatch(state: WsSearchState): WsSearchState {
  if (state.matches.length === 0) return state
  return { ...state, activeIndex: (state.activeIndex + 1) % state.matches.length }
}

export function prevWsMatch(state: WsSearchState): WsSearchState {
  if (state.matches.length === 0) return state
  return { ...state, activeIndex: (state.activeIndex - 1 + state.matches.length) % state.matches.length }
}
