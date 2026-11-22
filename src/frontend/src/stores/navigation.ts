import { ref } from 'vue'

export type MainModule = 'proxy' | 'traffic' | 'target' | 'repeater' | 'mock' | 'intruder' | 'hammer' | 'decoder' | 'comparer' | 'log' | 'settings' | 'plugins'

const modules: MainModule[] = ['proxy', 'traffic', 'target', 'repeater', 'mock', 'intruder', 'hammer', 'decoder', 'comparer', 'log', 'settings', 'plugins']
const currentMenu = ref<MainModule>('proxy')
const activePluginTab = ref('')

function openModule(moduleName: string): void {
  if (modules.includes(moduleName as MainModule)) {
    currentMenu.value = moduleName as MainModule
    activePluginTab.value = ''
  }
}

function openPluginTab(id: string): void {
  activePluginTab.value = id
}

export const navigationStore = {
  currentMenu,
  activePluginTab,
  openModule,
  openPluginTab
}
