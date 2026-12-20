import { ref } from 'vue'

export type MainModule =
  | 'proxy'
  | 'traffic'
  | 'target'
  | 'repeater'
  | 'mock'
  | 'intruder'
  | 'session'
  | 'authz'
  | 'pipeline'
  | 'environment'
  | 'hammer'
  | 'decoder'
  | 'comparer'
  | 'log'
  | 'settings'
  | 'plugins'

export type ProxyTab = 'intercept' | 'http-history' | 'websocket-history'

interface SettingsRequest {
  name: string
  nonce: number
}

const modules: MainModule[] = [
  'proxy',
  'traffic',
  'target',
  'repeater',
  'mock',
  'intruder',
  'session',
  'authz',
  'pipeline',
  'environment',
  'hammer',
  'decoder',
  'comparer',
  'log',
  'settings',
  'plugins'
]
const proxyTabs: ProxyTab[] = ['intercept', 'http-history', 'websocket-history']
const currentMenu = ref<MainModule>('proxy')
const activePluginTab = ref('')
const activeProxyTab = ref<ProxyTab>('http-history')
const requestedSetting = ref<SettingsRequest | null>(null)
let settingsRequestNonce = 0

type ModuleGuard = (name: MainModule) => MainModule | null
let moduleGuard: ModuleGuard | null = null

/** 供 moduleVisibility 注册：把被隐藏模块的进入请求改投到可用模块。 */
function setModuleGuard(guard: ModuleGuard | null): void {
  moduleGuard = guard
}

function resolveModule(moduleName: string): MainModule | null {
  if (!modules.includes(moduleName as MainModule)) return null
  const requested = moduleName as MainModule
  return moduleGuard ? moduleGuard(requested) : requested
}

function openModule(moduleName: string): void {
  const resolved = resolveModule(moduleName)
  if (!resolved) return
  currentMenu.value = resolved
  activePluginTab.value = ''
}

function openPluginTab(id: string): void {
  activePluginTab.value = id
}

function openProxyTab(tab: ProxyTab): void {
  if (!proxyTabs.includes(tab)) return
  if (!resolveModule('proxy')) return
  activeProxyTab.value = tab
  openModule('proxy')
}

function openSettings(name: string): void {
  const resolved = resolveModule('settings')
  if (!resolved) return
  requestedSetting.value = { name, nonce: ++settingsRequestNonce }
  openModule(resolved)
}

function consumeSettingsRequest(): SettingsRequest | null {
  const request = requestedSetting.value
  requestedSetting.value = null
  return request
}

export const navigationStore = {
  currentMenu,
  activePluginTab,
  activeProxyTab,
  requestedSetting,
  openModule,
  openPluginTab,
  openProxyTab,
  openSettings,
  consumeSettingsRequest,
  setModuleGuard
}
