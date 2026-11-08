import { snippetCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'

import { i18n } from '@/i18n'

export const HISTORY_ITEM_FIELDS = [
  { name: 'ID', type: 'int64', descKey: 'filter.goFields.id' },
  { name: 'Method', type: 'string', descKey: 'filter.goFields.method' },
  { name: 'URL', type: 'string', descKey: 'filter.goFields.url' },
  { name: 'Protocol', type: 'string', descKey: 'filter.goFields.protocol' },
  { name: 'Host', type: 'string', descKey: 'filter.goFields.host' },
  { name: 'TargetPort', type: 'uint16', descKey: 'filter.goFields.targetPort' },
  { name: 'Path', type: 'string', descKey: 'filter.goFields.path' },
  { name: 'Query', type: 'string', descKey: 'filter.goFields.query' },
  { name: 'RequestHeaders', type: 'map[string]string', descKey: 'filter.goFields.requestHeaders' },
  { name: 'ResponseHeaders', type: 'map[string]string', descKey: 'filter.goFields.responseHeaders' },
  { name: 'RequestBody', type: '[]byte', descKey: 'filter.goFields.requestBody' },
  { name: 'ResponseBody', type: '[]byte', descKey: 'filter.goFields.responseBody' },
  { name: 'StatusCode', type: 'int64', descKey: 'filter.goFields.statusCode' },
  { name: 'HasResponse', type: 'bool', descKey: 'filter.goFields.hasResponse' },
  { name: 'MIME', type: 'string', descKey: 'filter.goFields.mime' },
  { name: 'FileExtension', type: 'string', descKey: 'filter.goFields.fileExtension' },
  { name: 'HasURLParams', type: 'bool', descKey: 'filter.goFields.hasUrlParams' },
  { name: 'HasBodyParams', type: 'bool', descKey: 'filter.goFields.hasBodyParams' },
  { name: 'Note', type: 'string', descKey: 'filter.goFields.note' },
  { name: 'Color', type: 'string', descKey: 'filter.goFields.color' },
  { name: 'ListenerPort', type: '*uint16', descKey: 'filter.goFields.listenerPort' },
  { name: 'Timestamp', type: 'string', descKey: 'filter.goFields.timestamp' },
  { name: 'DurationMS', type: 'int64', descKey: 'filter.goFields.durationMs' },
  { name: 'InScope', type: 'bool', descKey: 'filter.goFields.inScope' }
] as const

function createMatchesSnippet() {
  const t = i18n.global.t
  return snippetCompletion(
    'func matches(item *HistoryItem) bool {\n\t${return true}\n}',
    { label: 'matches', type: 'function', detail: t('filter.goFields.matchesDetail'), info: t('filter.goFields.matchesInfo') }
  )
}

export function goCompletion(context: CompletionContext): CompletionResult | null {
  const t = i18n.global.t
  const itemMatch = context.matchBefore(/\bitem\.([A-Za-z_]\w*)?$/)
  if (itemMatch) {
    const property = itemMatch.text.slice(itemMatch.text.indexOf('.') + 1)
    return {
      from: itemMatch.to - property.length,
      options: HISTORY_ITEM_FIELDS.map(field => ({
        label: field.name,
        type: 'property',
        detail: field.type,
        info: t(field.descKey)
      }))
    }
  }
  const entryMatch = context.matchBefore(/\b(?:func\s+)?m[a-z]*$/)
  if (!entryMatch) return null
  return { from: entryMatch.from, options: [createMatchesSnippet()] }
}
