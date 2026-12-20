import { describe, expect, it } from 'vitest'
import { computed, ref } from 'vue'

import { writeRefModel } from './nodeParamsHelpers'

describe('writeRefModel', () => {
  it('空变量名仍识别为变量模式，允许继续输入', () => {
    const params = ref<Record<string, unknown>>({ to: { var: '' } })
    const model = writeRefModel(computed(() => params.value), 'to')
    expect(model.mode.value).toBe('var')
    model.varName.value = 'token'
    expect(model.mode.value).toBe('var')
    expect(params.value.to).toEqual({ var: 'token' })
  })

  it('切到变量模式写入空对象后保持变量模式', () => {
    const params = ref<Record<string, unknown>>({
      to: { location: 'header', selector: 'X-A' }
    })
    const model = writeRefModel(computed(() => params.value), 'to')
    expect(model.mode.value).toBe('header')
    model.mode.value = 'var'
    expect(params.value.to).toEqual({ var: '' })
    expect(model.mode.value).toBe('var')
    model.varName.value = 'k'
    expect(params.value.to).toEqual({ var: 'k' })
  })

  it('location 模式与选择器读写保持原有语义', () => {
    const params = ref<Record<string, unknown>>({
      to: { location: 'jsonPointer', selector: 'data.id' }
    })
    const model = writeRefModel(computed(() => params.value), 'to')
    expect(model.mode.value).toBe('jsonPointer')
    expect(model.selector.value).toBe('data.id')
    model.selector.value = 'data.token'
    expect(params.value.to).toEqual({ location: 'jsonPointer', selector: 'data.token' })
  })
})
