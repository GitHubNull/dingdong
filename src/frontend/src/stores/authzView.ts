import { ref } from 'vue'

/** 权限测试跨模块切换保留的页签与 API 规则选中键（仅内存）。 */
const activeTab = ref('test')
const selectedApiRuleKey = ref<string | null>(null)

export const authzViewStore = {
  activeTab,
  selectedApiRuleKey
}
