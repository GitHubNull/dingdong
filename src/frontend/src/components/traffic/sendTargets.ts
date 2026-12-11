import type { RequestItem } from '@/services/api'
import type { SendToComparerOptions } from '@/components/comparer/sendToComparer'

export interface TrafficSendOption {
  key: string
  labelKey: string
  opts: SendToComparerOptions
}

export type TrafficSendHandler = (requests: RequestItem[], opts?: SendToComparerOptions) => void

export interface TrafficSendTarget {
  id: string
  /** 中文兜底文案，展示一律走 labelKey/titleKey；动态文案（如插件名）用 labelText/titleText。 */
  label: string
  title: string
  labelKey: string
  titleKey: string
  /** 动态文案，优先于 labelKey/titleKey 渲染。 */
  labelText?: string
  titleText?: string
  /** 可选子项（如比较器的请求/响应 × 左/右侧），存在时按钮点击展开子菜单。 */
  options?: TrafficSendOption[]
  send: TrafficSendHandler
}

export interface TrafficSendHandlers {
  repeater: TrafficSendHandler
  intruder: TrafficSendHandler
  mock: TrafficSendHandler
  hammer: TrafficSendHandler
  comparer: TrafficSendHandler
}

/** 流量日志的分发目标注册表；新目标（插件等）在此追加即可。 */
export function trafficSendTargets(handlers: TrafficSendHandlers): TrafficSendTarget[] {
  return [
    {
      id: 'repeater',
      label: '发送到重放器',
      title: '在重放器中打开所选请求',
      labelKey: 'traffic.send.repeater',
      titleKey: 'traffic.send.repeaterTitle',
      send: handlers.repeater
    },
    {
      id: 'intruder',
      label: '发送到攻击',
      title: '在攻击模块中打开所选请求',
      labelKey: 'traffic.send.intruder',
      titleKey: 'traffic.send.intruderTitle',
      send: handlers.intruder
    },
    {
      id: 'mock',
      label: '发送到 Mock',
      title: '用所选请求预填 Mock 规则',
      labelKey: 'traffic.send.mock',
      titleKey: 'traffic.send.mockTitle',
      send: handlers.mock
    },
    {
      id: 'hammer',
      label: '发送到并发测试',
      title: '在并发测试中打开所选请求',
      labelKey: 'traffic.send.hammer',
      titleKey: 'traffic.send.hammerTitle',
      send: handlers.hammer
    },
    {
      id: 'comparer',
      label: '发送到比较',
      title: '追加到报文比较条目',
      labelKey: 'traffic.send.comparer',
      titleKey: 'traffic.send.comparerTitle',
      options: [
        { key: 'request-left', labelKey: 'comparer.send.requestLeft', opts: { type: 'request', side: 'left' } },
        { key: 'request-right', labelKey: 'comparer.send.requestRight', opts: { type: 'request', side: 'right' } },
        { key: 'response-left', labelKey: 'comparer.send.responseLeft', opts: { type: 'response', side: 'left' } },
        { key: 'response-right', labelKey: 'comparer.send.responseRight', opts: { type: 'response', side: 'right' } }
      ],
      send: handlers.comparer
    }
  ]
}
