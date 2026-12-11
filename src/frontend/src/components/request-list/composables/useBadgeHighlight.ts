import type { RequestItem } from '../../../services/api'
import { methodHighlightEnabled, statusCodeHighlightEnabled } from '../../../stores/syntaxHighlight'

const NEUTRAL_BADGE_CLASS = 'bg-gray-100 text-gray-800'

export function getMethodBadgeClass(record?: RequestItem): string {
  if (!methodHighlightEnabled.value) return NEUTRAL_BADGE_CLASS
  switch (record?.method) {
    case 'GET': return 'bg-green-100 text-green-800'
    case 'POST': return 'bg-blue-100 text-blue-800'
    case 'PUT': return 'bg-yellow-100 text-yellow-800'
    case 'DELETE': return 'bg-red-100 text-red-800'
    default: return NEUTRAL_BADGE_CLASS
  }
}

export function getStatusBadgeClass(record?: RequestItem): string {
  const status = record?.statusCode || 0
  if (!statusCodeHighlightEnabled.value || !status) return NEUTRAL_BADGE_CLASS
  if (status >= 200 && status < 300) return 'bg-green-100 text-green-800'
  if (status >= 300 && status < 400) return 'bg-yellow-100 text-yellow-800'
  if (status >= 400) return 'bg-red-100 text-red-800'
  return NEUTRAL_BADGE_CLASS
}
