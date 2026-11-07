import { ref, watch } from 'vue'

import type {
  AttackResultsConfig,
  AutoPauseConfig,
  ErrorHandlingConfig,
  GrepConfig,
  GrepExtractRule,
  GrepPayloadsConfig,
  HttpConfig,
  RedirectsConfig,
  RequestHeadersConfig
} from '@/services/api'
import { defaultIntruderSettings } from '@/services/api'

/**
 * 入侵器攻击设置（Burp Intruder Settings 对标）。
 * 模块级单例，持久化到 dingdong_intruder_settings_v1（缺字段 merge 默认值）。
 */

const STORAGE_KEY = 'dingdong_intruder_settings_v1'

interface PersistedSettings {
  grep: GrepConfig
  autoPause: AutoPauseConfig
  grepPayloads: GrepPayloadsConfig
  redirects: RedirectsConfig
  http: HttpConfig
  requestHeaders: RequestHeadersConfig
  errorHandling: ErrorHandlingConfig
  attackResults: AttackResultsConfig
}

const DEFAULT_GREP_MATCH = ['not found', 'unknown', 'uid=', 'c:\\', 'varchar']

function loadPersisted(): PersistedSettings {
  const defaults = {
    grep: {
      match: [] as string[],
      extract: [] as GrepExtractRule[],
      matchType: 'simpleString' as const,
      caseSensitive: false,
      excludeHttpHeaders: false,
      maxCaptureLength: undefined as number | undefined
    },
    ...defaultIntruderSettings()
  }
  let raw: Partial<PersistedSettings> = {}
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      raw = JSON.parse(stored) as Partial<PersistedSettings>
    } else {
      // 从旧版整体状态键迁移 grep 配置（一次性）
      const legacy = localStorage.getItem('dingdong_intruder_state')
      if (legacy) {
        const parsed = JSON.parse(legacy) as {
          grepMatch?: string[]
          grepExtract?: GrepExtractRule[]
        }
        raw = { grep: { ...defaults.grep, match: parsed.grepMatch ?? [], extract: parsed.grepExtract ?? [] } }
      }
    }
  } catch {
    raw = {}
  }
  return {
    grep: { ...defaults.grep, ...raw.grep },
    autoPause: { ...defaults.autoPause, ...raw.autoPause },
    grepPayloads: { ...defaults.grepPayloads, ...raw.grepPayloads },
    redirects: { ...defaults.redirects, ...raw.redirects },
    http: { ...defaults.http, ...raw.http },
    requestHeaders: { ...defaults.requestHeaders, ...raw.requestHeaders },
    errorHandling: { ...defaults.errorHandling, ...raw.errorHandling },
    attackResults: { ...defaults.attackResults, ...raw.attackResults }
  }
}

const persisted = loadPersisted()

const grep = ref<GrepConfig>(
  persisted.grep.match.length || persisted.grep.extract.length
    ? persisted.grep
    : { ...persisted.grep, match: DEFAULT_GREP_MATCH }
)
const autoPause = ref<AutoPauseConfig>(persisted.autoPause)
const grepPayloads = ref<GrepPayloadsConfig>(persisted.grepPayloads)
const redirects = ref<RedirectsConfig>(persisted.redirects)
const http = ref<HttpConfig>(persisted.http)
const requestHeaders = ref<RequestHeadersConfig>(persisted.requestHeaders)
const errorHandling = ref<ErrorHandlingConfig>(persisted.errorHandling)
const attackResults = ref<AttackResultsConfig>(persisted.attackResults)

watch(
  [grep, autoPause, grepPayloads, redirects, http, requestHeaders, errorHandling, attackResults],
  () => {
    const state: PersistedSettings = {
      grep: grep.value,
      autoPause: autoPause.value,
      grepPayloads: grepPayloads.value,
      redirects: redirects.value,
      http: http.value,
      requestHeaders: requestHeaders.value,
      errorHandling: errorHandling.value,
      attackResults: attackResults.value
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // 存储满时忽略持久化失败
    }
  },
  { deep: true }
)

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
