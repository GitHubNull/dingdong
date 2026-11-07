/** 拦截编辑器头部展示辅助。 */

export const getMethodClass = (method: string) => {
  const methodClasses: Record<string, string> = {
    'GET': 'method-get',
    'POST': 'method-post',
    'PUT': 'method-put',
    'DELETE': 'method-delete',
    'PATCH': 'method-patch',
    'HEAD': 'method-head',
    'OPTIONS': 'method-options'
  }
  return methodClasses[method] || 'method-default'
}

export const formatTimestamp = (timestamp: string) => {
  return new Date(timestamp).toLocaleString()
}
