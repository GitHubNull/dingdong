import { beforeEach, describe, expect, it, vi } from 'vitest'

const STORAGE_KEY = 'dingdong_intruder_settings_v1'
const LEGACY_KEY = 'dingdong_intruder_state'

// 测试环境为 node（无 jsdom）：提供内存版 localStorage 桩
const memoryStore = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key: string, value: string) => void memoryStore.set(key, String(value)),
  removeItem: (key: string) => void memoryStore.delete(key),
  clear: () => memoryStore.clear()
})

async function loadSettings() {
  const module = await import('./useIntruderSettings')
  return module.useIntruderSettings()
}

describe('useIntruderSettings', () => {
  beforeEach(() => {
    memoryStore.clear()
    vi.resetModules()
  })

  it('默认设置齐全且对齐 Burp 默认值', async () => {
    const settings = await loadSettings()
    expect(settings.grep.value.match).toEqual(['not found', 'unknown', 'uid=', 'c:\\', 'varchar'])
    expect(settings.grep.value.matchType).toBe('simpleString')
    expect(settings.grep.value.caseSensitive).toBe(false)
    expect(settings.errorHandling.value).toEqual({ retries: 3, retryPauseMs: 2000 })
    expect(settings.attackResults.value).toEqual({
      storeRequests: false,
      storeResponses: true,
      baseline: true
    })
    expect(settings.redirects.value.policy).toBe('always')
    expect(settings.http.value).toEqual({ override: false, reuseHttp1Connections: true, preferHttp2: false })
    expect(settings.requestHeaders.value).toEqual({ updateContentLength: true, setConnection: true })
    expect(settings.autoPause.value.enabled).toBe(false)
    expect(settings.grepPayloads.value.matchPreUrlEncoded).toBe(true)
  })

  it('忽略旧持久化键并保持默认值', async () => {
    memoryStore.set(
      STORAGE_KEY,
      JSON.stringify({ errorHandling: { retries: 7, retryPauseMs: 100 } })
    )
    memoryStore.set(
      LEGACY_KEY,
      JSON.stringify({ grepMatch: ['foo'], grepExtract: [] })
    )
    const settings = await loadSettings()
    expect(settings.errorHandling.value.retries).toBe(3)
    expect(settings.grep.value.match).toEqual(['not found', 'unknown', 'uid=', 'c:\\', 'varchar'])
  })

  it('修改设置不写 localStorage', async () => {
    const settings = await loadSettings()
    settings.redirects.value = { ...settings.redirects.value, policy: 'never' }
    expect(memoryStore.has(STORAGE_KEY)).toBe(false)
  })
})
