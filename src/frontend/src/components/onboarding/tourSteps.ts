import type { MainModule, ProxyTab } from '@/stores/navigation'

export interface TourStep {
  id: 'welcome' | 'proxy' | 'certificate' | 'history' | 'intercept' | 'repeater'
  module?: MainModule
  proxyTab?: ProxyTab
  settingName?: string
  targets: string[]
}

export const TOUR_STEPS: TourStep[] = [
  { id: 'welcome', module: 'proxy', targets: [] },
  { id: 'proxy', module: 'proxy', proxyTab: 'http-history', targets: ['proxy-toggle', 'status-toggle'] },
  { id: 'certificate', module: 'settings', settingName: 'certificate', targets: ['certificate-install'] },
  { id: 'history', module: 'proxy', proxyTab: 'http-history', targets: ['http-history-list'] },
  { id: 'intercept', module: 'proxy', proxyTab: 'intercept', targets: ['intercept-toggle'] },
  { id: 'repeater', module: 'repeater', targets: ['repeater-toolbar'] }
]
