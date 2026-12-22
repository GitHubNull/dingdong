import { ref } from 'vue'
import type { ScopeRuleKind } from '@/components/target/scopeRules'

/** 目标模块跨模块切换保留的选中/页签状态（仅内存）。 */
const activeTab = ref<'scope' | 'sitemap'>('scope')
const scopeSelectedKind = ref<ScopeRuleKind>('includes')
const scopeSelectedId = ref<string | null>(null)
const siteMapSelectedKey = ref<string | null>(null)

export const targetViewStore = {
  activeTab,
  scopeSelectedKind,
  scopeSelectedId,
  siteMapSelectedKey
}
