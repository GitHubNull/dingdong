import { afterEach, describe, expect, it } from 'vitest'
import {
  applyMethodHighlight,
  applyStatusCodeHighlight,
  applySyntaxHighlight,
  methodHighlightEnabled,
  statusCodeHighlightEnabled,
  syntaxHighlightEnabled
} from './syntaxHighlight'

describe('syntaxHighlight store', () => {
  afterEach(() => {
    applySyntaxHighlight(true)
    applyMethodHighlight(true)
    applyStatusCodeHighlight(true)
  })

  it('默认开启', () => {
    expect(syntaxHighlightEnabled.value).toBe(true)
    expect(methodHighlightEnabled.value).toBe(true)
    expect(statusCodeHighlightEnabled.value).toBe(true)
  })

  it('false 关闭、true 开启', () => {
    applySyntaxHighlight(false)
    expect(syntaxHighlightEnabled.value).toBe(false)
    applySyntaxHighlight(true)
    expect(syntaxHighlightEnabled.value).toBe(true)
  })

  it('缺省/异常值按默认开启处理', () => {
    applySyntaxHighlight(undefined)
    expect(syntaxHighlightEnabled.value).toBe(true)
    applySyntaxHighlight(null)
    expect(syntaxHighlightEnabled.value).toBe(true)
  })

  it('列表方法与状态码高亮独立开关', () => {
    applyMethodHighlight(false)
    applyStatusCodeHighlight(false)
    expect(methodHighlightEnabled.value).toBe(false)
    expect(statusCodeHighlightEnabled.value).toBe(false)
    expect(syntaxHighlightEnabled.value).toBe(true)

    applyMethodHighlight(true)
    expect(methodHighlightEnabled.value).toBe(true)
    expect(statusCodeHighlightEnabled.value).toBe(false)

    applyStatusCodeHighlight(undefined)
    applyMethodHighlight(null)
    expect(methodHighlightEnabled.value).toBe(true)
    expect(statusCodeHighlightEnabled.value).toBe(true)
  })
})
