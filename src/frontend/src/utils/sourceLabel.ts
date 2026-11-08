import { i18n } from '@/i18n'
/** 请求来源（source 列/过滤器）的友好展示：proxy 代理 / replay 重放 / plugin:<名称> 插件:<名称>。 */
export function formatSource(source?: string): string {
  if (!source) return i18n.global.t('request.source.proxy')
  if (source === 'proxy') return i18n.global.t('request.source.proxy')
  if (source === 'replay') return i18n.global.t('request.source.replay')
  if (source.toLowerCase().startsWith('plugin:')) {
    return i18n.global.t('request.source.pluginPrefix', { name: source.slice('plugin:'.length) })
  }
  return source
}
