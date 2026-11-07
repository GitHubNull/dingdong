import type { RequestItem } from '@/services/api'

export type TrafficSendHandler = (requests: RequestItem[]) => void

export interface TrafficSendTarget {
  id: string
  label: string
  title: string
  send: TrafficSendHandler
}

export interface TrafficSendHandlers {
  repeater: TrafficSendHandler
  intruder: TrafficSendHandler
}

/** 流量日志的分发目标注册表；新目标（插件等）在此追加即可。 */
export function trafficSendTargets(handlers: TrafficSendHandlers): TrafficSendTarget[] {
  return [
    {
      id: 'repeater',
      label: '发送到重放器',
      title: '在重放器中打开所选请求',
      send: handlers.repeater
    },
    {
      id: 'intruder',
      label: '发送到入侵器',
      title: '在入侵器中打开所选请求',
      send: handlers.intruder
    }
  ]
}
