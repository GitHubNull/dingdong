import { ref } from 'vue'

export type MainModule = 'proxy' | 'traffic' | 'target' | 'repeater' | 'intruder' | 'decoder' | 'log' | 'settings' | 'plugins'

const modules: MainModule[] = ['proxy', 'traffic', 'target', 'repeater', 'intruder', 'decoder', 'log', 'settings', 'plugins']
const currentMenu = ref<MainModule>('proxy')

function openModule(moduleName: string): void {
  if (modules.includes(moduleName as MainModule)) {
    currentMenu.value = moduleName as MainModule
  }
}

export const navigationStore = {
  currentMenu,
  openModule
}
