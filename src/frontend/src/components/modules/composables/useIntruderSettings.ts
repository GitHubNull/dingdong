import { ref } from 'vue'

import type {
  AttackResultsConfig,
  AutoPauseConfig,
  ErrorHandlingConfig,
  GrepConfig,
  GrepPayloadsConfig,
  HttpConfig,
  RedirectsConfig,
  RequestHeadersConfig
} from '@/services/api'
import { defaultIntruderSettings } from '@/services/api'

/**
 * 入侵器攻击设置（Burp Intruder Settings 对标）。
 * 模块级单例，仅内存；退出软件即清空。
 */

const DEFAULT_GREP_MATCH = ['not found', 'unknown', 'uid=', 'c:\\', 'varchar']
const defaults = defaultIntruderSettings()

const grep = ref<GrepConfig>({
  match: DEFAULT_GREP_MATCH,
  extract: [],
  matchType: 'simpleString',
  caseSensitive: false,
  excludeHttpHeaders: false,
  maxCaptureLength: undefined
})
const autoPause = ref<AutoPauseConfig>(defaults.autoPause)
const grepPayloads = ref<GrepPayloadsConfig>(defaults.grepPayloads)
const redirects = ref<RedirectsConfig>(defaults.redirects)
const http = ref<HttpConfig>(defaults.http)
const requestHeaders = ref<RequestHeadersConfig>(defaults.requestHeaders)
const errorHandling = ref<ErrorHandlingConfig>(defaults.errorHandling)
const attackResults = ref<AttackResultsConfig>(defaults.attackResults)

export function useIntruderSettings() {
  return {
    grep,
    autoPause,
    grepPayloads,
    redirects,
    http,
    requestHeaders,
    errorHandling,
    attackResults
  }
}
