import { snippetCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'

export const HISTORY_ITEM_FIELDS = [
  { name: 'ID', type: 'int64', description: '请求历史 ID' },
  { name: 'Method', type: 'string', description: 'HTTP 方法' },
  { name: 'URL', type: 'string', description: '完整请求 URL' },
  { name: 'Protocol', type: 'string', description: '协议，例如 http 或 https' },
  { name: 'Host', type: 'string', description: '目标主机名' },
  { name: 'TargetPort', type: 'uint16', description: '目标端口' },
  { name: 'Path', type: 'string', description: '请求路径，不含 query' },
  { name: 'Query', type: 'string', description: 'URL query 字符串' },
  { name: 'RequestHeaders', type: 'map[string]string', description: '请求头' },
  { name: 'ResponseHeaders', type: 'map[string]string', description: '响应头；无响应时为空 map' },
  { name: 'RequestBody', type: '[]byte', description: '请求正文原始字节' },
  { name: 'ResponseBody', type: '[]byte', description: '响应正文原始字节；无响应时为 nil' },
  { name: 'StatusCode', type: 'int64', description: 'HTTP 状态码；无响应时为 0' },
  { name: 'HasResponse', type: 'bool', description: '是否已捕获响应' },
  { name: 'MIME', type: 'string', description: '响应 MIME 类型' },
  { name: 'FileExtension', type: 'string', description: 'URL 文件扩展名' },
  { name: 'HasURLParams', type: 'bool', description: '是否包含 URL 参数' },
  { name: 'HasBodyParams', type: 'bool', description: '是否包含 Body 参数' },
  { name: 'Note', type: 'string', description: '用户备注' },
  { name: 'Color', type: 'string', description: '高亮颜色名称' },
  { name: 'ListenerPort', type: '*uint16', description: '监听端口；未知时为 nil' },
  { name: 'Timestamp', type: 'string', description: 'RFC3339 请求时间' },
  { name: 'DurationMS', type: 'int64', description: '请求耗时（毫秒）' },
  { name: 'InScope', type: 'bool', description: '是否位于当前 Target Scope 内' }
] as const

const matchesSnippet = snippetCompletion(
  'func matches(item *HistoryItem) bool {\n\t${return true}\n}',
  { label: 'matches', type: 'function', detail: 'HistoryItem 过滤入口', info: '返回 true 保留请求，返回 false 排除请求。' }
)

export function goCompletion(context: CompletionContext): CompletionResult | null {
  const itemMatch = context.matchBefore(/\bitem\.([A-Za-z_]\w*)?$/)
  if (itemMatch) {
    const property = itemMatch.text.slice(itemMatch.text.indexOf('.') + 1)
    return {
      from: itemMatch.to - property.length,
      options: HISTORY_ITEM_FIELDS.map(field => ({
        label: field.name,
        type: 'property',
        detail: field.type,
        info: field.description
      }))
    }
  }
  const entryMatch = context.matchBefore(/\b(?:func\s+)?m[a-z]*$/)
  if (!entryMatch) return null
  return { from: entryMatch.from, options: [matchesSnippet] }
}
