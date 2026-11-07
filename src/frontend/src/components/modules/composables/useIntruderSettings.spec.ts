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

  it('持久化缺失字段 merge 默认值', async () => {
    memoryStore.set(
      STORAGE_KEY,
      JSON.stringify({ errorHandling: { retries: 7, retryPauseMs: 100 } })
    )
    const settings = await loadSettings()
    expect(settings.errorHandling.value.retries).toBe(7)
    expect(settings.errorHandling.value.retryPauseMs).toBe(100)
    expect(settings.redirects.value.policy).toBe('always')
    expect(settings.attackResults.value.baseline).toBe(true)
    // 未持久化 grep 时回填 Burp 默认表达式
    expect(settings.grep.value.match).toEqual(['not found', 'unknown', 'uid=', 'c:\\', 'varchar'])
  })

  it('从旧版整体状态键迁移 grepMatch/grepExtract（一次性）', async () => {
    memoryStore.set(
      LEGACY_KEY,
      JSON.stringify({
        grepMatch: ['foo', 'bar'],
        grepExtract: [{ name: 'token', regex: 'token=(\\w+)', group: 1 }]
      })
    )
    const settings = await loadSettings()
    expect(settings.grep.value.match).toEqual(['foo', 'bar'])
    expect(settings.grep.value.extract).toEqual([{ name: 'token', regex: 'token=(\\w+)', group: 1 }])
    expect(settings.grep.value.matchType).toBe('simpleString')
  })

  it('修改后写回持久化键', async () => {
    const settings = await loadSettings()
    settings.redirects.value = { ...settings.redirects.value, policy: 'never' }
    await vi.waitFor(() => {
      const stored = JSON.parse(memoryStore.get(STORAGE_KEY) ?? '{}')
      expect(stored.redirects?.policy).toBe('never')
    })
  })
})
