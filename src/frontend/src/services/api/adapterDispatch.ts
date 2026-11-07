import type { CommunicationAdapter } from './communicationAdapter'
import { logger } from '../../utils/logger'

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
      if (!adapter.listSiteMap) throw new Error('适配器不支持站点地图')
      return adapter.listSiteMap()
    }
    case 'sitemap.requests': {
      if (!adapter.listSiteMapRequests) throw new Error('适配器不支持站点地图请求查询')
      return adapter.listSiteMapRequests(params?.host, params?.pathPrefix, params?.limit)
    }
    case 'websocket.sessions': {
      if (!adapter.getWebsocketSessions) throw new Error('适配器不支持 WebSocket 会话查询')
      return adapter.getWebsocketSessions(params?.limit, params?.offset)
    }
    case 'websocket.frames': {
      if (!adapter.getWebsocketFrames) throw new Error('适配器不支持 WebSocket 帧查询')
      return adapter.getWebsocketFrames(params?.sessionId, params?.direction, params?.frameType, params?.limit, params?.offset)
    }
    case 'websocket.frame': {
      if (!adapter.getWebsocketFrame) throw new Error('适配器不支持 WebSocket 帧详情')
      return adapter.getWebsocketFrame(params?.id)
    }
    case 'websocket.stats': {
      if (!adapter.getWebsocketStats) throw new Error('适配器不支持 WebSocket 统计')
      return adapter.getWebsocketStats()
    }
    case 'websocket.clear': {
      if (!adapter.clearWebsocketHistory) throw new Error('适配器不支持清空 WebSocket 历史')
      return adapter.clearWebsocketHistory()
    }
    default:
      logger.warn(`Unknown method called: ${method}`, params)
      throw new Error(`Unknown method: ${method}`)
  }
}
