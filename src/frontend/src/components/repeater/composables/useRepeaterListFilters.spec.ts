import { describe, expect, it } from 'vitest'
import type { RequestItem } from '@/services/api'
import { filterRepeaterRequests, type RepeaterListFilters } from './useRepeaterListFilters'

function makeRequest(patch: Partial<RequestItem>): RequestItem {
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
    hasResponse: true,
    timestamp,
    duration: 0,
    ...patch
  }
}

const emptyFilters: RepeaterListFilters = {
  search: '',
  method: [],
  host: '',
  statusCode: ''
}

const requests = [
  makeRequest({ id: 'a', method: 'GET', host: 'api.example.com', path: '/users', statusCode: 200 }),
  makeRequest({ id: 'b', method: 'POST', host: 'api.example.com', path: '/users', statusCode: 201 }),
  makeRequest({ id: 'c', method: 'GET', host: 'static.example.com', path: '/assets/app.js', statusCode: 304 }),
  makeRequest({ id: 'd', method: 'DELETE', host: 'other.test', path: '/users/1', statusCode: 503 })
]

function filterIds(patch: Partial<RepeaterListFilters>) {
  return filterRepeaterRequests(requests, { ...emptyFilters, ...patch }).map(item => item.id)
}

describe('repeater local filters', () => {
  it('returns all requests when filters are empty', () => {
    expect(filterIds({})).toEqual(['a', 'b', 'c', 'd'])
  })

  it('searches URL, method, host and path', () => {
    expect(filterIds({ search: 'assets' })).toEqual(['c'])
    expect(filterIds({ search: 'post' })).toEqual(['b'])
    expect(filterIds({ search: 'other.test' })).toEqual(['d'])
  })

  it('combines method, host and status conditions', () => {
    expect(filterIds({ method: ['GET'], host: 'api.example' })).toEqual(['a'])
    expect(filterIds({ statusCode: '200-299' })).toEqual(['a', 'b'])
    expect(filterIds({ method: ['DELETE'], statusCode: '503' })).toEqual(['d'])
  })

  it('matches any selected method', () => {
    expect(filterIds({ method: ['GET', 'POST'] })).toEqual(['a', 'b', 'c'])
  })

  it('returns an empty list when no rows match', () => {
    expect(filterIds({ search: 'missing', method: ['POST'] })).toEqual([])
  })
})
