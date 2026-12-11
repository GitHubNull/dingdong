import { afterEach, describe, expect, it } from 'vitest'
import type { RequestItem } from '../../../services/api'
import { applyMethodHighlight, applyStatusCodeHighlight } from '../../../stores/syntaxHighlight'
import { getMethodBadgeClass, getStatusBadgeClass } from './useBadgeHighlight'

const req = (method: string, statusCode?: number): RequestItem => ({ method, statusCode }) as RequestItem

describe('useBadgeHighlight', () => {
  afterEach(() => {
    applyMethodHighlight(true)
    applyStatusCodeHighlight(true)
  })

  it('默认按方法与状态码分组着色', () => {
    expect(getMethodBadgeClass(req('GET'))).toBe('bg-green-100 text-green-800')
    expect(getMethodBadgeClass(req('POST'))).toBe('bg-blue-100 text-blue-800')
    expect(getMethodBadgeClass(req('OPTIONS'))).toBe('bg-gray-100 text-gray-800')
    expect(getStatusBadgeClass(req('GET', 204))).toBe('bg-green-100 text-green-800')
    expect(getStatusBadgeClass(req('GET', 302))).toBe('bg-yellow-100 text-yellow-800')
    expect(getStatusBadgeClass(req('GET', 404))).toBe('bg-red-100 text-red-800')
    expect(getStatusBadgeClass(req('GET', undefined))).toBe('bg-gray-100 text-gray-800')
  })

  it('开关关闭时回退灰色徽标', () => {
    applyMethodHighlight(false)
    applyStatusCodeHighlight(false)
    expect(getMethodBadgeClass(req('GET'))).toBe('bg-gray-100 text-gray-800')
    expect(getMethodBadgeClass(req('POST'))).toBe('bg-gray-100 text-gray-800')
    expect(getStatusBadgeClass(req('GET', 200))).toBe('bg-gray-100 text-gray-800')
    expect(getStatusBadgeClass(req('GET', 302))).toBe('bg-gray-100 text-gray-800')
    expect(getStatusBadgeClass(req('GET', 500))).toBe('bg-gray-100 text-gray-800')
  })
})
