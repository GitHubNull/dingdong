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
  | 'hammer'
  | 'decoder'
  | 'comparer'
  | 'log'
  | 'settings'
  | 'plugins'

const modules: MainModule[] = [
  'proxy',
  'traffic',
  'target',
  'repeater',
  'mock',
  'intruder',
  'session',
  'authz',
  'hammer',
  'decoder',
  'comparer',
  'log',
  'settings',
  'plugins'
]
const currentMenu = ref<MainModule>('proxy')
const activePluginTab = ref('')

type ModuleGuard = (name: MainModule) => MainModule | null
let moduleGuard: ModuleGuard | null = null

/** 供 moduleVisibility 注册：把被隐藏模块的进入请求改投到可用模块。 */
function setModuleGuard(guard: ModuleGuard | null): void {
  moduleGuard = guard
}

function openModule(moduleName: string): void {
  if (!modules.includes(moduleName as MainModule)) return
  const requested = moduleName as MainModule
  const resolved = moduleGuard ? moduleGuard(requested) : requested
  if (!resolved) return
  currentMenu.value = resolved
  activePluginTab.value = ''
}

function openPluginTab(id: string): void {
  activePluginTab.value = id
}

export const navigationStore = {
  currentMenu,
  activePluginTab,
  openModule,
  openPluginTab,
  setModuleGuard
}
