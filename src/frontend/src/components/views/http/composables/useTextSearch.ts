import { computed, nextTick, ref, type Ref } from 'vue'

export interface TextSearchOptions {
  regex?: boolean
  caseSensitive: boolean
  wholeWord?: boolean
  autoScroll?: boolean
}

export interface TextSearchResult {
  start: number
  end: number
}

export interface TextSearchConfig {
  /** 正则非法时回退到普通字符串搜索（Raw 视图行为） */
  fallbackToPlainOnRegexError?: boolean
  /** 正则匹配到空串时推进 lastIndex，避免死循环（Raw 视图行为） */
  advanceOnEmptyRegexMatch?: boolean
  /** 自定义匹配（如十六进制字节模式）：返回 null 表示回退默认字面搜索 */
  customSearch?: (query: string) => TextSearchResult[] | null
  /** 自定义命中项滚动定位（虚拟列表用）：提供后不再查询 DOM 高亮节点 */
  scrollToMatch?: (result: TextSearchResult, index: number) => void
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function highlightMatches(
  content: string,
  results: TextSearchResult[],
  currentMatch: number
): string {
  let html = escapeHtml(content)

  if (!results.length) return html

  let offset = 0
  results.forEach((result, index) => {
    const isCurrentMatch = index === currentMatch
    const highlightClass = isCurrentMatch ? 'search-highlight-current' : 'search-highlight'
    const start = result.start + offset
    const end = result.end + offset

    const before = html.substring(0, start)
    const match = html.substring(start, end)
    const after = html.substring(end)

    html = before + `<span class="${highlightClass}">${match}</span>` + after
    offset += `<span class="${highlightClass}"></span>`.length
  })

  return html
}

function findPlainMatches(content: string, query: string, caseSensitive: boolean): TextSearchResult[] {
  const results: TextSearchResult[] = []
  const searchContent = caseSensitive ? content : content.toLowerCase()
  const searchQuery = caseSensitive ? query : query.toLowerCase()
  let index = 0

  while ((index = searchContent.indexOf(searchQuery, index)) !== -1) {
    results.push({
      start: index,
      end: index + query.length
    })
    index++
  }

  return results
}

export function normalizeSearchOptions(options?: TextSearchOptions): TextSearchOptions {
  return {
    regex: options?.regex ?? false,
    caseSensitive: options?.caseSensitive ?? false,
    autoScroll: options?.autoScroll ?? true
  }
}

export function useTextSearch(
  getContent: () => string,
  searchOptions: Ref<TextSearchOptions>,
  config: TextSearchConfig = {}
) {
  const searchQuery = ref('')
  const searchResults = ref<TextSearchResult[]>([])
  const currentMatch = ref(0)
  const contentElement = ref<HTMLElement>()

  const highlightedContent = computed(() => {
    if (!searchQuery.value || searchResults.value.length === 0) {
      return escapeHtml(getContent())
    }
    return highlightMatches(getContent(), searchResults.value, currentMatch.value)
  })

  const shouldAutoScroll = (options: TextSearchOptions): boolean => options.autoScroll !== false

  function scrollToMatch(): void {
    if (config.scrollToMatch) {
      const result = searchResults.value[currentMatch.value]
      if (result) config.scrollToMatch(result, currentMatch.value)
      return
    }
    nextTick(() => {
      const element = contentElement.value
      if (!element) return

      const highlight = element.querySelector('.search-highlight-current')
      if (highlight) {
        highlight.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        })
      }
    })
  }

  function handleSearch(query?: unknown, options?: TextSearchOptions): void {
    const searchText = (typeof query === 'string' && query) || searchQuery.value
    if (!searchText) {
      // 已经是空结果时不重复赋新数组，避免触发搜索 watch 造成多余的红点刷新/滚屏
      if (searchResults.value.length > 0 || currentMatch.value !== 0) {
        searchResults.value = []
        currentMatch.value = 0
      }
      return
    }

    const content = getContent()
    const currentOptions = options || searchOptions.value
    let results: TextSearchResult[] = []

    try {
      if (currentOptions.regex) {
        const flags = currentOptions.caseSensitive ? 'g' : 'gi'
        const regex = new RegExp(searchText, flags)
        let match: RegExpExecArray | null

        while ((match = regex.exec(content)) !== null) {
          results.push({
            start: match.index,
            end: match.index + match[0].length
          })
          if (config.advanceOnEmptyRegexMatch && match[0].length === 0) {
            regex.lastIndex++
          }
          if (!regex.global) break
        }
      } else {
        const custom = config.customSearch?.(searchText)
        results = custom ?? findPlainMatches(content, searchText, currentOptions.caseSensitive)
      }
    } catch (error) {
      if (config.fallbackToPlainOnRegexError) {
        console.warn('正则表达式语法错误:', error)
        results = findPlainMatches(content, searchText, currentOptions.caseSensitive)
      } else {
        results = []
      }
    }

    searchResults.value = results
    currentMatch.value = 0

    if (results.length > 0 && shouldAutoScroll(currentOptions)) {
      scrollToMatch()
    }
  }

  function findNext(): void {
    if (searchResults.value.length === 0) return

    currentMatch.value = (currentMatch.value + 1) % searchResults.value.length
    if (shouldAutoScroll(searchOptions.value)) {
      scrollToMatch()
    }
  }

  function findPrevious(): void {
    if (searchResults.value.length === 0) return

    currentMatch.value = currentMatch.value === 0
      ? searchResults.value.length - 1
      : currentMatch.value - 1

    if (shouldAutoScroll(searchOptions.value)) {
      scrollToMatch()
    }
  }

  return {
    searchQuery,
    searchResults,
    currentMatch,
    contentElement,
    highlightedContent,
    handleSearch,
    findNext,
    findPrevious,
    scrollToMatch
  }
}
