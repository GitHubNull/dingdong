/**
 * 设置模块的静态目录：5 组 19 页与每页的作用域声明。
 * scopes 决定【用户】【项目】标签下的可见性；双作用域页在页内切换实际编辑层级。
 * 仅描述数据，不依赖 Vue 或具体设置组件。
 */

export type SettingScope = 'user' | 'project'
export type ScopeFilter = 'all' | SettingScope

export interface SettingItem {
  name: string
  title: string
  icon: string
  component: string
  scopes: SettingScope[]
}

export interface SettingGroup {
  name: string
  title: string
  items: SettingItem[]
}

const USER_ONLY: SettingScope[] = ['user']
const USER_PROJECT: SettingScope[] = ['user', 'project']

export const SETTING_GROUPS: SettingGroup[] = [
  {
    name: 'tool',
    title: 'settings.groups.tool',
    items: [
      {
        name: 'proxy',
        title: 'settings.items.proxy',
        icon: 'dd-listener',
        component: 'ProxySettings',
        scopes: USER_ONLY
      },
      {
        name: 'intercept',
        title: 'settings.items.intercept',
        icon: 'dd-intercept-rules',
        component: 'InterceptSettings',
        scopes: USER_PROJECT
      },
      {
        name: 'proxyAuto',
        title: 'settings.items.proxyAuto',
        icon: 'dd-wand',
        component: 'ProxyAutoSettings',
        scopes: USER_PROJECT
      },
      {
        name: 'mock',
        title: 'settings.items.mock',
        icon: 'dd-mock',
        component: 'MockSettings',
        scopes: USER_PROJECT
      },
      {
        name: 'repeater',
        title: 'settings.items.repeater',
        icon: 'dd-repeater',
        component: 'RepeaterSettings',
        scopes: USER_ONLY
      },
      {
        name: 'cli',
        title: 'settings.items.cli',
        icon: 'dd-server',
        component: 'CliSettings',
        scopes: USER_ONLY
      }
    ]
  },
  {
    name: 'project',
    title: 'settings.groups.project',
    items: [
      {
        name: 'scope',
        title: 'settings.items.scope',
        icon: 'dd-scope',
        component: 'TargetScopeSettings',
        scopes: USER_PROJECT
      },
      {
        name: 'traffic',
        title: 'settings.items.traffic',
        icon: 'dd-traffic-log',
        component: 'TrafficSettings',
        scopes: USER_PROJECT
      },
      {
        name: 'logging',
        title: 'settings.items.logging',
        icon: 'dd-log',
        component: 'LoggingSettings',
        scopes: USER_ONLY
      },
      {
        name: 'projectBackup',
        title: 'settings.items.projectBackup',
        icon: 'dd-history',
        component: 'ProjectBackupSettings',
        scopes: USER_ONLY
      }
    ]
  },
  {
    name: 'network',
    title: 'settings.groups.network',
    items: [
      {
        name: 'networkConnections',
        title: 'settings.items.networkConnections',
        icon: 'dd-link',
        component: 'NetworkConnectionsSettings',
        scopes: USER_ONLY
      },
      {
        name: 'networkHttp',
        title: 'settings.items.networkHttp',
        icon: 'dd-globe',
        component: 'NetworkHttpSettings',
        scopes: USER_ONLY
      },
      {
        name: 'networkTls',
        title: 'settings.items.networkTls',
        icon: 'dd-lock',
        component: 'NetworkTlsSettings',
        scopes: USER_ONLY
      },
      {
        name: 'networkDns',
        title: 'settings.items.networkDns',
        icon: 'dd-server',
        component: 'NetworkDnsSettings',
        scopes: USER_ONLY
      },
      {
        name: 'certificate',
        title: 'settings.items.certificate',
        icon: 'dd-certificate',
        component: 'CertificateSettings',
        scopes: USER_ONLY
      }
    ]
  },
  {
    name: 'ui',
    title: 'settings.groups.ui',
    items: [
      {
        name: 'display',
        title: 'settings.items.display',
        icon: 'dd-palette',
        component: 'DisplaySettings',
        scopes: USER_ONLY
      },
      {
        name: 'messageEditor',
        title: 'settings.items.messageEditor',
        icon: 'dd-font-size',
        component: 'MessageEditorSettings',
        scopes: USER_ONLY
      },
      {
        name: 'shortcuts',
        title: 'settings.items.shortcuts',
        icon: 'dd-keyboard',
        component: 'ShortcutSettings',
        scopes: USER_ONLY
      }
    ]
  },
  {
    name: 'suite',
    title: 'settings.groups.suite',
    items: [
      {
        name: 'suiteProject',
        title: 'settings.items.suiteProject',
        icon: 'dd-project',
        component: 'SuiteProjectSettings',
        scopes: USER_ONLY
      }
    ]
  }
]