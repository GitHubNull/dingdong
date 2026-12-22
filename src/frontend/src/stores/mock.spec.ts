// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockConfig, RequestItem } from '@/services/api'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  getMockConfig: vi.fn(),
  saveMockConfig: vi.fn(),
  getRequestDetail: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  toastError: vi.fn(),
  openModule: vi.fn()
}))

vi.mock('@/services/api', () => ({
  apiService: {
    getMockConfig: mocks.getMockConfig,
    saveMockConfig: mocks.saveMockConfig,
    getRequestDetail: mocks.getRequestDetail
  }
}))

vi.mock('@/composables/useToast', () => ({
  toast: { success: mocks.toastSuccess, info: mocks.toastInfo, error: mocks.toastError }
}))

vi.mock('@/i18n', () => ({
  i18n: { global: { t: (key: string) => key } }
}))

vi.mock('@/stores/navigation', () => ({
  navigationStore: { openModule: mocks.openModule }
}))

import { defaultMockConfig } from '@/services/api/mockTypes'
import { mockStore } from './mock'

function rule(id: string, pattern = `https://example.com/${id}`) {
  return {
    id,
    name: `rule-${id}`,
    enabled: true,
    priority: 0,
    method: '',
    matchType: 'equals' as const,
    pattern,
    response: { type: 'static' as const, status: 200, headers: {}, bodyBase64: '', delayMs: 0 }
  }
}

function configWith(rules = [rule('a'), rule('b')]): MockConfig {
  return { ...defaultMockConfig(), rules }
}

function request(overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: 1,
    dataSequence: 0,
    method: 'GET',
    host: 'example.com',
    targetPort: 443,
    url: 'https://example.com/api/login',
    path: '/api/login',
    statusCode: 201,
    dateTime: new Date(0),
    responseLength: 0,
    contentType: 'application/json',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: true,
    isModified: false,
    isTLS: true,
    timestamp: new Date(0),
    duration: 0,
    responseHeaders: {
      'Content-Type': 'application/json',
      'Content-Length': '999',
      'Transfer-Encoding': 'chunked',
      'Content-Encoding': 'gzip',
      'X-Trace': 'abc'
    },
    responseBodyBase64: 'b2s=',
    ...overrides
  }
}

beforeEach(async () => {
  vi.clearAllMocks()
  mockStore.query.value = ''
  mocks.getMockConfig.mockResolvedValue(configWith())
  mocks.saveMockConfig.mockImplementation(async (config: MockConfig) =>
    JSON.parse(JSON.stringify(config))
  )
  await mockStore.load()
})

describe('mockStore load and selection', () => {
  it('loads config and selects the first rule', () => {
    expect(mockStore.loaded.value).toBe(true)
    expect(mockStore.config.value.rules).toHaveLength(2)
    expect(mockStore.selectedId.value).toBe('a')
    expect(mockStore.selectedRule.value?.id).toBe('a')
    expect(mockStore.dirty.value).toBe(false)
  })

  it('filters rules by name, method, pattern and match type', () => {
    mockStore.query.value = 'rule-b'
    expect(mockStore.filteredRules.value.map((item) => item.id)).toEqual(['b'])
    mockStore.query.value = 'GET'
    expect(mockStore.filteredRules.value).toHaveLength(0)
    mockStore.query.value = 'equals'
    expect(mockStore.filteredRules.value).toHaveLength(2)
  })

  it('reports load failures without marking loaded', async () => {
    mocks.getMockConfig.mockRejectedValueOnce(new Error('boom'))
    await mockStore.load()
    expect(mocks.toastError).toHaveBeenCalledWith('boom')
  })
})

describe('mockStore rule CRUD', () => {
  it('adds a rule with default name and selects it', () => {
    const added = mockStore.addRule()
    expect(added.name).toBe('mock.rules.defaultName')
    expect(added.priority).toBe(2)
    expect(added.response.type).toBe('static')
    expect(mockStore.config.value.rules).toHaveLength(3)
    expect(mockStore.selectedId.value).toBe(added.id)
    expect(mockStore.dirty.value).toBe(true)
  })

  it('replaces a rule in place and removes it with neighbouring selection', () => {
    mockStore.select('b')
    mockStore.replaceRule({ ...rule('b'), name: 'changed' })
    expect(mockStore.selectedRule.value?.name).toBe('changed')

    mockStore.removeRule('b')
    expect(mockStore.config.value.rules.map((item) => item.id)).toEqual(['a'])
    expect(mockStore.selectedId.value).toBe('a')

    mockStore.select('a')
    mockStore.removeRule('a')
    expect(mockStore.selectedId.value).toBeNull()
    expect(mockStore.selectedRule.value).toBeNull()
  })

  it('saves config, clears dirty and reports failure keeping dirty', async () => {
    mockStore.setEnabled(false)
    expect(mockStore.dirty.value).toBe(true)
    expect(await mockStore.save()).toBe(true)
    expect(mocks.saveMockConfig).toHaveBeenCalledTimes(1)
    expect(mockStore.config.value.enabled).toBe(false)
    expect(mockStore.dirty.value).toBe(false)
    expect(mocks.toastSuccess).toHaveBeenCalledWith('mock.toast.saved')

    mockStore.setEnabled(true)
    mocks.saveMockConfig.mockRejectedValueOnce(new Error('deny'))
    expect(await mockStore.save()).toBe(false)
    expect(mockStore.dirty.value).toBe(true)
    expect(mocks.toastError).toHaveBeenCalledWith('deny')
  })
})

describe('mockStore import and export', () => {
  it('serializes config as pretty JSON', () => {
    expect(JSON.parse(mockStore.exportJson()).rules).toHaveLength(2)
  })

  it('rejects invalid JSON and configs without rules', async () => {
    expect(await mockStore.importJson('{oops')).toBe(false)
    expect(mocks.toastError).toHaveBeenCalledWith('mock.toast.invalidJson')
    expect(await mockStore.importJson('{"enabled":true}')).toBe(false)
    expect(mocks.saveMockConfig).not.toHaveBeenCalled()
  })

  it('replaces rules, fills missing ids and saves', async () => {
    const imported = {
      ...defaultMockConfig(),
      rules: [{ ...rule(''), id: '', name: 'imported' }]
    }
    expect(await mockStore.importJson(JSON.stringify(imported))).toBe(true)
    expect(mockStore.config.value.rules).toHaveLength(1)
    expect(mockStore.config.value.rules[0].name).toBe('imported')
    expect(mockStore.config.value.rules[0].id).not.toBe('')
    expect(mockStore.selectedId.value).toBe(mockStore.config.value.rules[0].id)
    expect(mocks.saveMockConfig).toHaveBeenCalledTimes(1)
  })
})

describe('mockStore prefillFromRequests', () => {
  it('derives an equals rule with a stripped static response', async () => {
    const added = await mockStore.prefillFromRequests([request()])
    expect(added).toBe(1)
    const rule = mockStore.config.value.rules[2]
    expect(rule.method).toBe('GET')
    expect(rule.matchType).toBe('equals')
    expect(rule.pattern).toBe('https://example.com/api/login')
    expect(rule.name).toBe('GET /api/login')
    expect(rule.response.type).toBe('static')
    if (rule.response.type !== 'static') throw new Error('unreachable')
    expect(rule.response.status).toBe(201)
    expect(rule.response.bodyBase64).toBe('b2s=')
    expect(rule.response.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Trace': 'abc'
    })
    expect(mocks.openModule).toHaveBeenCalledWith('mock')
    expect(mocks.toastSuccess).toHaveBeenCalledWith('mock.toast.prefilled')
  })

  it('fetches details when the list item has no response payload', async () => {
    mocks.getRequestDetail.mockResolvedValueOnce(request({ statusCode: 202, responseBodyBase64: 'eA==' }))
    await mockStore.prefillFromRequests([request({ responseHeaders: undefined, responseBodyBase64: undefined })])
    expect(mocks.getRequestDetail).toHaveBeenCalledTimes(1)
    const rule = mockStore.config.value.rules[2]
    if (rule.response.type !== 'static') throw new Error('unreachable')
    expect(rule.response.status).toBe(202)
    expect(rule.response.bodyBase64).toBe('eA==')
  })

  it('fetches details for list rows whose responseHeaders is an empty object', async () => {
    mocks.getRequestDetail.mockResolvedValueOnce(request({ statusCode: 202, responseHeaders: { 'X-A': '1' }, responseBodyBase64: 'eA==' }))
    await mockStore.prefillFromRequests([request({
      id: 5,
      responseHeaders: {},
      responseBody: '',
      responseBodyBase64: undefined
    })])
    expect(mocks.getRequestDetail).toHaveBeenCalledWith(5)
    const rule = mockStore.config.value.rules[2]
    if (rule.response.type !== 'static') throw new Error('unreachable')
    expect(rule.response.status).toBe(202)
    expect(rule.response.bodyBase64).toBe('eA==')
  })

  it('caps prefills at 20 and reports the truncation', async () => {
    const many = Array.from({ length: 25 }, (_, index) => request({ id: index + 1 }))
    const added = await mockStore.prefillFromRequests(many)
    expect(added).toBe(20)
    expect(mockStore.config.value.rules).toHaveLength(22)
    expect(mocks.toastInfo).toHaveBeenCalledWith('mock.toast.prefillCapped')
  })

  it('refuses to prefill when the rule limit is reached', async () => {
    mockStore.config.value.maxRules = 2
    expect(await mockStore.prefillFromRequests([request()])).toBe(0)
    expect(mocks.toastError).toHaveBeenCalledWith('mock.toast.ruleLimit')
    expect(mockStore.config.value.rules).toHaveLength(2)
  })
})
