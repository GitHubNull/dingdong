import { ref } from 'vue'

/** 会话管理跨模块切换保留的页签与选中会话 id（仅内存）。 */
const activeTab = ref('sessions')
const selectedSessionId = ref<string | null>(null)

export const sessionViewStore = {
  activeTab,
  selectedSessionId
}
