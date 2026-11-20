import type { Locale } from '@/i18n/locale'

/**
 * 设置模块的静态配置：分组结构、默认值与表单状态类型。
 * 仅描述数据，不依赖 Vue 或具体设置组件。
 */

export interface SettingItem {
  name: string
  title: string
  icon: string
  component: string
}

export interface SettingGroup {
  name: string
  title: string
  items: SettingItem[]
}

export interface ProxySettingsData {
  port: number
  autoStart: boolean
  enableHttps: boolean
  logLevel: string
  maxConnections: number
  timeout: number
}

export interface CertificateSettingsData {
  autoInstall: boolean
  rootCAPath: string
  certPath: string
  keyPath: string
  organization: string
  country: string
}

export interface UISettingsData {
  theme: string
  language: Locale
  fontSize: number
  showLineNumbers: boolean
  enableSyntaxHighlight: boolean
  autoSaveLayout: boolean
}

export interface PerformanceSettingsData {
  maxRequests: number
  enableCache: boolean
  cacheSize: number
  enableCompression: boolean
  workerThreads: number
}

export interface SecuritySettingsData {
  enableAuth: boolean
  username: string
  password: string
  allowedHosts: string[]
  blockedHosts: string[]
  enableRateLimit: boolean
  rateLimit: number
}

export interface AdvancedSettingsData {
  enableDebugMode: boolean
  logToFile: boolean
  logFilePath: string
  enableMetrics: boolean
  metricsPort: number
  customHeaders: string[]
}

export interface LoggingSettingsData {
  fileEnabled: boolean
  fileDir: string
  filePrefix: string
  fileDateFormat: string
  fileRotation: string
  timeFormat: string
  dbLimit: number
}

export interface SettingsState {
  proxy: ProxySettingsData
  /** 拦截规则页经真实 IPC 自管状态（与拦截面板弹窗共用配置），这里仅占位。 */
  intercept: Record<string, never>
  certificate: CertificateSettingsData
  ui: UISettingsData
  performance: PerformanceSettingsData
  security: SecuritySettingsData
  advanced: AdvancedSettingsData
  logging: LoggingSettingsData
  /** 工程备份页自管状态（config/projects.yaml 经真实 IPC），这里仅占位。 */
  projectBackup: Record<string, never>
  /** 网络设置四页经真实 IPC 自管状态，这里仅占位以满足设置模块的动态 v-model 绑定。 */
  networkConnections: Record<string, never>
  networkHttp: Record<string, never>
  networkTls: Record<string, never>
  networkDns: Record<string, never>
  /** 快捷键页自管状态（localStorage dingdong_shortcuts），仅占位同上。 */
  shortcuts: Record<string, never>
  /** 代理自动化页经真实 IPC 自管状态（与代理页弹窗共用编辑器），这里仅占位。 */
  proxyAuto: Record<string, never>
}

export type SettingKey = keyof SettingsState

export const SETTING_GROUPS: SettingGroup[] = [
  {
    name: 'basic',
    title: 'settings.groups.basic',
    items: [
      { name: 'proxy', title: 'settings.items.proxy', icon: 'fas fa-exchange-alt', component: 'ProxySettings' },
      { name: 'intercept', title: 'settings.items.intercept', icon: 'dd-intercept-rules', component: 'InterceptSettings' },
      { name: 'proxyAuto', title: 'settings.items.proxyAuto', icon: 'dd-proxy-auto', component: 'ProxyAutoSettings' },
      { name: 'certificate', title: 'settings.items.certificate', icon: 'fas fa-certificate', component: 'CertificateSettings' },
      { name: 'ui', title: 'settings.items.ui', icon: 'fas fa-palette', component: 'UISettings' },
      { name: 'shortcuts', title: 'settings.items.shortcuts', icon: 'fas fa-keyboard', component: 'ShortcutSettings' },
      { name: 'projectBackup', title: 'settings.items.projectBackup', icon: 'fas fa-history', component: 'ProjectBackupSettings' }
    ]
  },
  {
    name: 'network',
    title: 'settings.groups.network',
    items: [
      { name: 'networkConnections', title: 'settings.items.networkConnections', icon: 'fas fa-network-wired', component: 'NetworkConnectionsSettings' },
      { name: 'networkHttp', title: 'settings.items.networkHttp', icon: 'fas fa-globe', component: 'NetworkHttpSettings' },
      { name: 'networkTls', title: 'settings.items.networkTls', icon: 'fas fa-lock', component: 'NetworkTlsSettings' },
      { name: 'networkDns', title: 'settings.items.networkDns', icon: 'fas fa-server', component: 'NetworkDnsSettings' }
    ]
  },
  {
    name: 'advanced',
    title: 'settings.groups.advanced',
    items: [
      { name: 'performance', title: 'settings.items.performance', icon: 'fas fa-tachometer-alt', component: 'PerformanceSettings' },
      { name: 'security', title: 'settings.items.security', icon: 'fas fa-shield-alt', component: 'SecuritySettings' },
      { name: 'logging', title: 'settings.items.logging', icon: 'fas fa-file-alt', component: 'LoggingSettings' },
      { name: 'advanced', title: 'settings.items.advanced', icon: 'fas fa-cogs', component: 'AdvancedSettings' }
    ]
  }
]

/** 每次调用都返回全新对象，避免重置时复用可变数组引用。 */
export const createDefaultSettings = (): SettingsState => ({
  proxy: {
    port: 8888,
    autoStart: false,
    enableHttps: true,
    logLevel: 'info',
    maxConnections: 1000,
    timeout: 30000
  },
  intercept: {},
  certificate: {
    autoInstall: true,
    rootCAPath: '',
    certPath: '',
    keyPath: '',
    organization: 'DingDong Proxy',
    country: 'CN'
  },
  ui: {
    theme: 'light',
    language: 'zh-CN',
    fontSize: 14,
    showLineNumbers: true,
    enableSyntaxHighlight: true,
    autoSaveLayout: true
  },
  performance: {
    maxRequests: 10000,
    enableCache: true,
    cacheSize: 100,
    enableCompression: true,
    workerThreads: 4
  },
  security: {
    enableAuth: false,
    username: '',
    password: '',
    allowedHosts: [],
    blockedHosts: [],
    enableRateLimit: false,
    rateLimit: 100
  },
  advanced: {
    enableDebugMode: false,
    logToFile: true,
    logFilePath: '',
    enableMetrics: true,
    metricsPort: 9090,
    customHeaders: []
  },
  logging: {
    fileEnabled: false,
    fileDir: '',
    filePrefix: 'dingdong',
    fileDateFormat: '%Y-%m-%d',
    fileRotation: 'daily',
    timeFormat: '%Y-%m-%d %H:%M:%S.%.5f',
    dbLimit: 640_000
  },
  networkConnections: {},
  networkHttp: {},
  networkTls: {},
  networkDns: {},
  projectBackup: {},
  shortcuts: {},
  proxyAuto: {}
})
