/** 请求来源（source 列/过滤器）的友好展示：proxy 代理 / replay 重放 / plugin:<名称> 插件:<名称>。 */
export function formatSource(source?: string): string {
  if (!source) return '代理'
  if (source === 'proxy') return '代理'
  if (source === 'replay') return '重放'
  if (source.toLowerCase().startsWith('plugin:')) {
    return `插件:${source.slice('plugin:'.length)}`
  }
  return source
}
