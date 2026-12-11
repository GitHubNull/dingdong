import { afterEach, describe, expect, it } from 'vitest'
import { applySyntaxHighlight, syntaxHighlightEnabled } from './syntaxHighlight'

describe('syntaxHighlight store', () => {
  afterEach(() => {
    applySyntaxHighlight(true)
  })

  it('默认开启', () => {
    expect(syntaxHighlightEnabled.value).toBe(true)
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
})
