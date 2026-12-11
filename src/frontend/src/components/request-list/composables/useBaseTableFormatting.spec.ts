import { afterEach, describe, expect, it } from 'vitest'
import { applyMethodHighlight, applyStatusCodeHighlight } from '../../../stores/syntaxHighlight'
import { useBaseTableFormatting } from './useBaseTableFormatting'

describe('useBaseTableFormatting highlight switches', () => {
  afterEach(() => {
    applyMethodHighlight(true)
    applyStatusCodeHighlight(true)
  })

  it('默认按方法与状态码分组着色', () => {
    const { getMethodVariant, getStatusVariant } = useBaseTableFormatting()
    expect(getMethodVariant('GET')).toBe('success')
    expect(getMethodVariant('POST')).toBe('primary')
    expect(getMethodVariant('OPTIONS')).toBe('secondary')
    expect(getStatusVariant(204)).toBe('success')
    expect(getStatusVariant(302)).toBe('info')
    expect(getStatusVariant(404)).toBe('warning')
    expect(getStatusVariant(502)).toBe('danger')
  })

  it('开关关闭时回退中性徽标', () => {
    applyMethodHighlight(false)
    applyStatusCodeHighlight(false)
    const { getMethodVariant, getStatusVariant } = useBaseTableFormatting()
    expect(getMethodVariant('GET')).toBe('secondary')
    expect(getMethodVariant('POST')).toBe('secondary')
    expect(getStatusVariant(200)).toBe('secondary')
    expect(getStatusVariant(302)).toBe('secondary')
    expect(getStatusVariant(500)).toBe('secondary')
  })
})
