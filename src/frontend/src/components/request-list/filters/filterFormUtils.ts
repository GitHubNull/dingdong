import { i18n } from '@/i18n'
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
  const t = i18n.global.t
  if (filters.statusExpression.trim() && parseStatusExpression(filters.statusExpression) === null) {
    errors.push(t('filter.errors.invalidStatus'))
  }
  if (filters.listenerPorts.trim() && parseListenerPorts(filters.listenerPorts) === null) {
    errors.push(t('filter.errors.invalidListenerPorts'))
  }

  const search = filters.advancedSearch
  if (search.negative && !search.term.trim()) {
    errors.push(t('filter.errors.negativeNeedsTerm'))
  }
  if (search.term.trim() && !Object.values(search.fields).some(Boolean)) {
    errors.push(t('filter.errors.needSearchField'))
  }
  if (search.regex && search.term) {
    try {
      new RegExp(search.term, search.caseSensitive ? '' : 'i')
    } catch {
      errors.push(t('filter.errors.invalidRegex'))
    }
  }
  if (filters.script.enabled && !filters.script.source.trim()) {
    errors.push(t('filter.errors.scriptNeedsSource'))
  }

  const categories = new Set(['html', 'script', 'xml', 'css', 'text', 'image', 'binary'])
  const unknownCategory = filters.mimeTypes.find(category => !categories.has(category))
  if (unknownCategory) errors.push(t('filter.errors.unknownMime', { category: unknownCategory }))
  return errors
}
