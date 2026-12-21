import { describe, expect, it } from 'vitest'
import type { RequestItem } from '../services/api'
import { createDefaultFilterConfig } from './requestFilterConfig'
import type { FilterConfig } from './requestFilterTypes'
import {
  filterRequests,
  getRequestTotalSize,
  normalizeExtension,
  normalizeMimeType
} from './requestFilterUtils'

type TestRequest = RequestItem

function makeRequest(patch: Partial<TestRequest> = {}): TestRequest {
  const timestamp = new Date('2026-01-01T00:00:00Z')
  return {
    id: 1,
    dataSequence: 1,
    method: 'GET',
    host: 'example.com',
    targetPort: 80,
    url: 'http://example.com/path',
    path: '/path',
    statusCode: 200,
    dateTime: timestamp,
    responseLength: 0,
    contentType: '',
    hasParams: false,
    hasBodyParams: false,
    isModified: false,
    isTLS: false,
    timestamp,
    duration: 0,
    hasResponse: true,
    ...patch
  }
}

function filterIds(requests: TestRequest[], patch: Partial<FilterConfig>): Array<number | string> {
  const filters = { ...createDefaultFilterConfig(), ...patch }
  return filterRequests(requests, filters).map(request => request.id)
}

describe('quick and range filters', () => {
  it('combines quick filters and preserves inclusive time and size bounds', () => {
    const timestamp = new Date('2026-01-02T03:04:05Z')
    const matching = makeRequest({
      id: 'match',
      method: 'POST',
      host: 'api.example.com',
      path: '/users',
      statusCode: 201,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      requestBody: 'abcd',
      timestamp
    })
    const other = makeRequest({ id: 'other', statusCode: 404, host: 'other.test' })
    const size = getRequestTotalSize(matching)
    const filters: Partial<FilterConfig> = {
      search: 'api.example',
      method: ['POST'],
      host: 'example',
      statusCode: ['200-299'],
      contentType: 'json',
      timeRange: { start: timestamp, end: timestamp },
      sizeRange: { min: size, max: size }
    }
    expect(filterIds([matching, other], filters)).toEqual(['match'])
  })

  it('matches any selected method and status code entry', () => {
    const requests = [
      makeRequest({ id: 'get-200', method: 'GET', statusCode: 200 }),
      makeRequest({ id: 'post-201', method: 'POST', statusCode: 201 }),
      makeRequest({ id: 'put-404', method: 'PUT', statusCode: 404 }),
      makeRequest({ id: 'delete-500', method: 'DELETE', statusCode: 500 })
    ]
    expect(filterIds(requests, { method: ['GET', 'POST'] })).toEqual(['get-200', 'post-201'])
    expect(filterIds(requests, { statusCode: ['200-201', '404'] })).toEqual(['get-200', 'post-201', 'put-404'])
  })
})

describe('response and parameter filters', () => {
  const requests = [
    makeRequest({ id: 'url', hasParams: true }),
    makeRequest({ id: 'body', hasBodyParams: true }),
    makeRequest({ id: 'both', hasParams: true, hasBodyParams: true, hasResponse: false }),
    makeRequest({ id: 'none', hasResponse: false })
  ]

  it('distinguishes URL and body parameters with all tri-state values', () => {
    expect(filterIds(requests, { parameterized: 'yes' })).toEqual(['url', 'body', 'both'])
    expect(filterIds(requests, { parameterized: 'no' })).toEqual(['none'])
    expect(filterIds(requests, { parameterized: 'any' })).toHaveLength(4)
    expect(filterIds(requests, { urlParams: 'yes' })).toEqual(['url', 'both'])
    expect(filterIds(requests, { urlParams: 'no' })).toEqual(['body', 'none'])
    expect(filterIds(requests, { bodyParams: 'yes' })).toEqual(['body', 'both'])
    expect(filterIds(requests, { bodyParams: 'no' })).toEqual(['url', 'none'])
  })

  it('filters response presence', () => {
    expect(filterIds(requests, { response: 'present' })).toEqual(['url', 'body'])
    expect(filterIds(requests, { response: 'missing' })).toEqual(['both', 'none'])
    expect(filterIds(requests, { response: 'any' })).toHaveLength(4)
  })
})

describe('MIME filters', () => {
  const cases = [
    ['html', 'Text/HTML; charset=UTF-8'],
    ['script', 'application/x-javascript'],
    ['ecmascript', 'text/ecmascript'],
    ['xml', 'application/json; charset=utf-8'],
    ['atom', 'application/atom+xml'],
    ['css', 'text/css'],
    ['text', 'text/plain'],
    ['image', 'image/png'],
    ['binary', 'application/octet-stream']
  ] as const
  const requests = cases.map(([id, contentType]) => makeRequest({
    id,
    responseHeaders: { 'Content-Type': contentType }
  }))

  it.each([
    ['html', ['html']],
    ['script', ['script', 'ecmascript']],
    ['xml', ['xml', 'atom']],
    ['css', ['css']],
    ['text', ['text']],
    ['image', ['image']],
    ['binary', ['binary']]
  ])('classifies %s MIME values', (category, expected) => {
    expect(filterIds(requests, { mimeTypes: [category] })).toEqual(expected)
  })

  it('honors request/response sources and normalized custom MIME matching', () => {
    const pair = [
      makeRequest({
        id: 'request-json',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        responseHeaders: { 'content-type': 'text/html' }
      }),
      makeRequest({
        id: 'response-json',
        headers: { 'content-type': 'text/html' },
        responseHeaders: { 'content-type': 'Application/JSON; charset=utf-8' }
      })
    ]
    expect(filterIds(pair, { mimeTypes: ['xml'], mimeSource: 'request' })).toEqual(['request-json'])
    expect(filterIds(pair, { mimeTypes: ['xml'], mimeSource: 'response' })).toEqual(['response-json'])
    expect(filterIds(pair, { mimeTypes: ['xml'], mimeSource: 'either' })).toHaveLength(2)
    expect(filterIds(pair, { customMime: 'JSON', mimeSource: 'response' })).toEqual(['response-json'])
  })

  it('falls back to list content type for response MIME when response headers are absent', () => {
    const listRows = [
      makeRequest({ id: 'json-response', hasResponse: true, contentType: 'application/json; charset=utf-8' }),
      makeRequest({ id: 'request-only', hasResponse: false, contentType: 'application/json' })
    ]
    expect(filterIds(listRows, { mimeTypes: ['xml'], mimeSource: 'response' })).toEqual(['json-response'])
    expect(filterIds(listRows, { mimeTypes: ['xml'], mimeSource: 'either' })).toEqual(['json-response'])
  })
})

describe('status, extension, note and color filters', () => {
  it('matches comma-separated exact statuses and ranges', () => {
    const requests = [200, 201, 301, 404, 500].map(statusCode => makeRequest({ id: statusCode, statusCode }))
    expect(filterIds(requests, { statusExpression: '200-201, 404' })).toEqual([200, 201, 404])
    expect(filterIds(requests, { statusExpression: '500' })).toEqual([500])
    expect(filterIds(requests, { statusExpression: 'invalid' })).toEqual([])
  })

  it('normalizes extensions, supports (none), and gives hide priority', () => {
    const requests = [
      makeRequest({ id: 'js', fileExtension: '.JS' }),
      makeRequest({ id: 'css', fileExtension: 'css' }),
      makeRequest({ id: 'missing' }),
      makeRequest({ id: 'empty', fileExtension: '' })
    ]
    expect(filterIds(requests, { extensionShow: ['js', '(none)'] })).toEqual(['js', 'missing', 'empty'])
    expect(filterIds(requests, {
      extensionShow: ['js', '(none)'],
      extensionHide: ['(none)']
    })).toEqual(['js'])
    expect(filterIds(requests, { extensionHide: ['.js'] })).toEqual(['css', 'missing', 'empty'])
  })

  it('filters note presence and text', () => {
    const requests = [
      makeRequest({ id: 'note', note: 'Auth token' }),
      makeRequest({ id: 'fallback', notes: 'legacy note' }),
      makeRequest({ id: 'empty', note: ' ' })
    ]
    expect(filterIds(requests, { noteCondition: 'with' })).toEqual(['note', 'fallback'])
    expect(filterIds(requests, { noteCondition: 'without' })).toEqual(['empty'])
    expect(filterIds(requests, { noteSearch: 'AUTH' })).toEqual(['note'])
  })

  it('matches colorMark and color, including unmarked requests', () => {
    const requests = [
      makeRequest({ id: 'red', colorMark: 'Red' }),
      makeRequest({ id: 'blue', color: 'blue' }),
      makeRequest({ id: 'none', colorMark: '', color: '' })
    ]
    expect(filterIds(requests, { colors: ['red', 'none'] })).toEqual(['red', 'none'])
    expect(filterIds(requests, { colors: ['blue'] })).toEqual(['blue'])
  })
})

describe('listener and remote filter boundaries', () => {
  it('matches listener ports, ranges and only nullish unknown values', () => {
    const requests = [
      makeRequest({ id: '8888', listenPort: 8888 }),
      makeRequest({ id: '9000', listenPort: 9000 }),
      makeRequest({ id: 'undefined', listenPort: undefined }),
      makeRequest({ id: 'null', listenPort: null as unknown as number }),
      makeRequest({ id: 'zero', listenPort: 0 })
    ]
    expect(filterIds(requests, { listenerPorts: '8888,9001-9003, unknown' })).toEqual([
      '8888', 'undefined', 'null'
    ])
    expect(filterIds(requests, { listenerPorts: '9000-9001' })).toEqual(['9000'])
    expect(filterIds(requests, { listenerPorts: 'unknown' })).toEqual(['undefined', 'null'])
  })

  it('leaves advanced search, scope and scripts to remote ID matching', () => {
    const requests = [makeRequest({ id: 'local' })]
    expect(filterIds(requests, {
      inScopeOnly: true,
      advancedSearch: {
        ...createDefaultFilterConfig().advancedSearch,
        term: 'remote-only',
        negative: true
      },
      script: { enabled: true, source: 'return false' },
      advancedMode: 'settings'
    })).toEqual(['local'])
  })

  it('filters by traffic source and keeps the condition in script mode', () => {
    const requests = [
      makeRequest({ id: 'default' }),
      makeRequest({ id: 'proxy', source: 'proxy' }),
      makeRequest({ id: 'replay', source: 'replay' }),
      makeRequest({ id: 'plugin-a', source: 'plugin:scanner' }),
      makeRequest({ id: 'plugin-b', source: 'plugin:fuzzer' })
    ]
    expect(filterIds(requests, { source: '' })).toEqual(['default', 'proxy', 'replay', 'plugin-a', 'plugin-b'])
    expect(filterIds(requests, { source: 'proxy' })).toEqual(['default', 'proxy'])
    expect(filterIds(requests, { source: 'replay', advancedMode: 'script' })).toEqual(['replay'])
    expect(filterIds(requests, { source: 'plugin' })).toEqual(['plugin-a', 'plugin-b'])
    expect(filterIds(requests, { source: 'plugin', pluginName: 'scanner' })).toEqual(['plugin-a'])
    expect(filterIds(requests, { source: 'plugin', pluginName: 'SCANNER' })).toEqual(['plugin-a'])
    expect(filterIds(requests, { source: 'plugin', pluginName: 'missing' })).toEqual([])
  })

  it('ignores settings metadata in script mode but preserves quick conditions', () => {
    const requests = [
      makeRequest({ id: 'match', method: 'POST', hasResponse: false }),
      makeRequest({ id: 'wrong-method', method: 'GET', hasResponse: false }),
      makeRequest({ id: 'wrong-response', method: 'POST', hasResponse: true })
    ]
    expect(filterIds(requests, {
      advancedMode: 'script',
      method: ['POST'],
      response: 'missing',
      colors: ['red'],
      listenerPorts: 'unknown'
    })).toEqual(['match', 'wrong-response'])
  })

  it('ignores settings metadata in match mode but preserves quick conditions', () => {
    const requests = [
      makeRequest({ id: 'match', method: 'POST', statusCode: 200, hasResponse: false }),
      makeRequest({ id: 'wrong-method', method: 'GET', statusCode: 200, hasResponse: false }),
      makeRequest({ id: 'wrong-status', method: 'POST', statusCode: 500, hasResponse: false }),
      makeRequest({ id: 'present', method: 'POST', statusCode: 200, hasResponse: true })
    ]
    expect(filterIds(requests, {
      advancedMode: 'match',
      method: ['POST'],
      statusCode: ['200'],
      response: 'missing',
      match: { enabled: true, mode: 'simple', simple: 'GET,,/api', yaml: '' }
    })).toEqual(['match', 'present'])
  })
})

describe('normalizers', () => {
  it('removes MIME parameters and normalizes extension spellings', () => {
    expect(normalizeMimeType(' Application/JSON; Charset=UTF-8 ')).toBe('application/json')
    expect(normalizeExtension('.SVG')).toBe('svg')
    expect(normalizeExtension(undefined)).toBe('(none)')
  })
})
