/**
 * DdIcon 领域功能图标名称（C 类）与路线图预留（E 类）。
 * C 类替换代理 tab、状态栏、证书/工程/移动端等品牌触点；E 类为后续模块预留。
 */
export const DD_ICON_NAMES_DOMAIN = [
  // C 类：领域功能
  'dd-intercept',
  'dd-intercept-rules',
  'dd-forward',
  'dd-drop',
  'dd-certificate',
  'dd-project',
  'dd-mobile-qr',
  'dd-vpn',
  'dd-websocket',
  'dd-ws-frame',
  'dd-scope',
  'dd-sitemap',
  'dd-capture',
  'dd-listener',
  'dd-replay-send',
  'dd-history',
  'dd-traffic-log',
  // E 类：路线图预留（Burp 对标后续模块）
  'dd-comparer',
  'dd-sequencer',
  'dd-extender',
  'dd-collaborator',
  'dd-session',
  'dd-notes'
] as const

export type DdIconNameDomain = (typeof DD_ICON_NAMES_DOMAIN)[number]
