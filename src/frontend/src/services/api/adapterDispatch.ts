import type { CommunicationAdapter } from './communicationAdapter'
import { logger } from '../../utils/logger'
import { i18n } from '@/i18n'

export async function dispatchAdapterCall(
  adapter: CommunicationAdapter,
  method: string,
  params?: any
): Promise<any> {
  switch (method) {
    case 'proxy.start': return adapter.startProxy(params?.port)
    case 'proxy.stop': return adapter.stopProxy()
    case 'proxy.getStatus': return adapter.getProxyStatus()
    case 'proxy.getConfig': return adapter.getProxyConfig()
    case 'proxy.saveListeners': return adapter.saveProxyListeners(params?.listeners ?? [])
    case 'requests.list': return adapter.getRequests(params)
    case 'requests.get': return adapter.getRequest(params?.id)
    case 'requests.delete': return adapter.deleteRequests(params?.ids)
    case 'requests.clear': return adapter.clearRequests()
    case 'intercept.enable': return adapter.enableIntercept()
    case 'intercept.disable': return adapter.disableIntercept()
    case 'intercept.getQueue': return adapter.getInterceptQueue()
    case 'replay.getHistory': return adapter.getReplayHistory(params)
    case 'sitemap.list': {
      if (!adapter.listSiteMap) throw new Error(i18n.global.t('common.api.noSiteMap'))
      return adapter.listSiteMap()
    }
    case 'sitemap.requests': {
      if (!adapter.listSiteMapRequests) throw new Error(i18n.global.t('common.api.noSiteMapRequests'))
      return adapter.listSiteMapRequests(params?.host, params?.pathPrefix, params?.limit)
    }
    case 'websocket.sessions': {
      if (!adapter.getWebsocketSessions) throw new Error(i18n.global.t('common.api.noWsSessions'))
      return adapter.getWebsocketSessions(params?.limit, params?.offset)
    }
    case 'websocket.frames': {
      if (!adapter.getWebsocketFrames) throw new Error(i18n.global.t('common.api.noWsFrames'))
      return adapter.getWebsocketFrames(params?.sessionId, params?.direction, params?.frameType, params?.limit, params?.offset)
    }
    case 'websocket.frame': {
      if (!adapter.getWebsocketFrame) throw new Error(i18n.global.t('common.api.noWsFrame'))
      return adapter.getWebsocketFrame(params?.id)
    }
    case 'websocket.stats': {
      if (!adapter.getWebsocketStats) throw new Error(i18n.global.t('common.api.noWsStats'))
      return adapter.getWebsocketStats()
    }
    case 'websocket.clear': {
      if (!adapter.clearWebsocketHistory) throw new Error(i18n.global.t('common.api.noWsClear'))
      return adapter.clearWebsocketHistory()
    }
    default:
      logger.warn(`Unknown method called: ${method}`, params)
      throw new Error(`Unknown method: ${method}`)
  }
}
