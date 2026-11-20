import { ref, watch } from 'vue'

import {
  cloneProxyAutoConfig,
  defaultProxyAutoHttpRules,
  type ProxyAutoConfig
} from '@/services/api'

export function useProxyAutoEditor(getConfig: () => ProxyAutoConfig) {
  const draft = ref<ProxyAutoConfig>(cloneProxyAutoConfig(getConfig()))

  const reset = () => {
    draft.value = cloneProxyAutoConfig(getConfig())
  }

  watch(getConfig, () => reset())

  /** 只重置 HTTP 匹配替换规则表为默认预置（齿轮「恢复默认规则」）。 */
  const restoreDefaultHttpRules = () => {
    draft.value.httpRules = defaultProxyAutoHttpRules().map(rule => ({ ...rule }))
  }

  return {
    draft,
    reset,
    snapshot: () => cloneProxyAutoConfig(draft.value),
    restoreDefaultHttpRules
  }
}
