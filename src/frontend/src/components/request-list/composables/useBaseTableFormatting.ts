import { methodHighlightEnabled, statusCodeHighlightEnabled } from '../../../stores/syntaxHighlight'
import { formatTimeOnly } from '@/stores/datetimeFormat'

type BadgeVariant = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'method-get' | 'method-post' | 'method-put' | 'method-delete' | 'method-patch' | 'method-other' | 'status-success' | 'status-info' | 'status-warning' | 'status-danger' | 'status-default'

export function useBaseTableFormatting() {
  const getMethodVariant = (method: string): BadgeVariant => {
    if (!methodHighlightEnabled.value) return 'secondary'
    switch (method?.toUpperCase()) {
      case 'GET': return 'success'
      case 'POST': return 'primary'
      case 'PUT': return 'warning'
      case 'DELETE': return 'danger'
      case 'PATCH': return 'info'
      default: return 'secondary'
    }
  }

  const getStatusVariant = (status: number): BadgeVariant => {
    if (!statusCodeHighlightEnabled.value) return 'secondary'
    if (status >= 200 && status < 300) return 'success'
    if (status >= 300 && status < 400) return 'info'
    if (status >= 400 && status < 500) return 'warning'
    if (status >= 500) return 'danger'
    return 'secondary'
  }

  const formatUrl = (url: string): string => {
    try {
      const urlObj = new URL(url)
      const path = urlObj.pathname + urlObj.search
      return path.length > 50 ? path.substring(0, 47) + '...' : path
    } catch {
      return url
    }
  }

  const formatContentType = (contentType: string): string => {
    if (!contentType) return '-'
    const mainType = contentType.split(';')[0]
    return mainType
  }

  const formatSize = (size: number): string => {
    if (!size) return '-'
    if (size < 1024) return `${size}B`
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`
    return `${(size / (1024 * 1024)).toFixed(1)}MB`
  }

  const formatDuration = (duration: number): string => {
    if (!duration) return '-'
    if (duration < 1000) return `${duration}ms`
    return `${(duration / 1000).toFixed(2)}s`
  }

  const formatTime = (timestamp: number): string => {
    return formatTimeOnly(timestamp)
  }

  return {
    getMethodVariant,
    getStatusVariant,
    formatUrl,
    formatContentType,
    formatSize,
    formatDuration,
    formatTime
  }
}
