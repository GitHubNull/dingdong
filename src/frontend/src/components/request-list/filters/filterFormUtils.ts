import { parseListenerPorts, parseStatusExpression } from '../../../composables/requestFilterUtils'
import { projectEffectiveFilterConfig } from '../../../composables/requestFilterConfig'
import type { FilterConfig } from '../../../composables/requestFilterTypes'

export {
  createDefaultFilterConfig,
  hasActiveAdvancedFilter,
  hasRemoteFilter,
  normalizeFilterConfig,
  projectEffectiveFilterConfig
} from '../../../composables/requestFilterConfig'
export type { FilterConfigInput } from '../../../composables/requestFilterConfig'

export function validateFilterConfig(filters: FilterConfig): string[] {
  filters = projectEffectiveFilterConfig(filters)
  const errors: string[] = []
  if (filters.statusExpression.trim() && parseStatusExpression(filters.statusExpression) === null) {
    errors.push('状态码表达式无效，请输入 100-599 的精确码或范围')
  }
  if (filters.listenerPorts.trim() && parseListenerPorts(filters.listenerPorts) === null) {
    errors.push('监听端口表达式无效，请输入 1-65535 的端口、范围或 unknown')
  }

  const search = filters.advancedSearch
  if (search.negative && !search.term.trim()) {
    errors.push('排除搜索必须填写搜索内容')
  }
  if (search.term.trim() && !Object.values(search.fields).some(Boolean)) {
    errors.push('请至少选择一个搜索字段')
  }
  if (search.regex && search.term) {
    try {
      new RegExp(search.term, search.caseSensitive ? '' : 'i')
    } catch {
      errors.push('高级搜索正则表达式无效')
    }
  }
  if (filters.script.enabled && !filters.script.source.trim()) {
    errors.push('启用脚本过滤时必须填写脚本源码')
  }

  const categories = new Set(['html', 'script', 'xml', 'css', 'text', 'image', 'binary'])
  const unknownCategory = filters.mimeTypes.find(category => !categories.has(category))
  if (unknownCategory) errors.push(`未知的 MIME 类别: ${unknownCategory}`)
  return errors
}
