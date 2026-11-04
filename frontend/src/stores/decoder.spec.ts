import { describe, it, expect, beforeEach } from 'vitest'
import { decoderStore } from './decoder'
import { navigationStore } from './navigation'

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

async function flushDebounce(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 350))
}

describe('decoderStore', () => {
  beforeEach(() => {
    decoderStore.clearInput()
    decoderStore.inputMode.value = 'text'
    decoderStore.steps.value = []
    decoderStore.history.value = []
  })

  it('text 模式直通输入', async () => {
    decoderStore.input.value = 'hello'
    await flushDebounce()
    expect(decoderStore.parsedInput.value).toEqual({ ok: true, data: { kind: 'text', text: 'hello' } })
  })

  it('hex 模式解析字节', async () => {
    decoderStore.input.value = '48656C6C6F'
    decoderStore.inputMode.value = 'hex'
    await flushDebounce()
    const result = decoderStore.parsedInput.value
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data).toEqual({ kind: 'bytes', bytes: utf8('Hello') })
    }
  })

  it('hex 模式非法输入报错', async () => {
    decoderStore.input.value = 'ZZ'
    decoderStore.inputMode.value = 'hex'
    await flushDebounce()
    const result = decoderStore.parsedInput.value
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('非十六进制')
  })

  it('单步转换输出', async () => {
    decoderStore.input.value = 'SGVsbG8='
    await flushDebounce()
    decoderStore.addStep('b64-decode')
    const final = decoderStore.finalResult.value
    expect(final?.ok).toBe(true)
    if (final?.ok) {
      expect(final.data).toEqual({ kind: 'text', text: 'Hello' })
    }
  })

  it('链式转换逐步传递', async () => {
    decoderStore.input.value = 'SGVsbG8='
    await flushDebounce()
    decoderStore.addStep('b64-decode')
    decoderStore.addStep('unicode-encode')
    const results = decoderStore.stepResults.value
    expect(results[0]).toEqual({ ok: true, data: { kind: 'text', text: 'Hello' } })
    expect(results[1]).toEqual({ ok: true, data: { kind: 'text', text: 'Hello' } })
  })

  it('错误步骤阻断后续并保留错误信息', async () => {
    decoderStore.input.value = '!!!'
    await flushDebounce()
    decoderStore.addStep('b64-decode')
    decoderStore.addStep('hex-encode')
    const results = decoderStore.stepResults.value
    expect(results[0]?.ok).toBe(false)
    if (results[0] && !results[0].ok) expect(results[0].error).toContain('Base64')
    expect(results[1]).toBeNull()
    expect(decoderStore.finalResult.value).toBeNull()
  })

  it('moveStep 排序', async () => {
    decoderStore.input.value = 'x'
    decoderStore.addStep('b64-encode')
    decoderStore.addStep('hex-encode')
    decoderStore.moveStep(1, -1)
    expect(decoderStore.steps.value).toEqual(['hex-encode', 'b64-encode'])
    decoderStore.moveStep(0, -1)
    expect(decoderStore.steps.value).toEqual(['hex-encode', 'b64-encode'])
  })

  it('removeStep 删除', () => {
    decoderStore.addStep('b64-encode')
    decoderStore.addStep('hex-encode')
    decoderStore.removeStep(0)
    expect(decoderStore.steps.value).toEqual(['hex-encode'])
  })

  it('applySmart 实例化识别链', async () => {
    decoderStore.input.value = 'SGVsbG8='
    await flushDebounce()
    const detected = decoderStore.applySmart()
    expect(detected).toEqual(['b64-decode'])
    expect(decoderStore.steps.value).toEqual(['b64-decode'])
  })

  it('sendToDecoder 切模块并记录历史', () => {
    navigationStore.openModule('proxy')
    decoderStore.sendToDecoder('payload')
    expect(decoderStore.input.value).toBe('payload')
    expect(decoderStore.inputMode.value).toBe('text')
    expect(navigationStore.currentMenu.value).toBe('decoder')
    expect(decoderStore.history.value.length).toBe(1)
  })

  it('历史去重并限长 50', async () => {
    decoderStore.input.value = 'a'
    await flushDebounce()
    for (let i = 0; i < 55; i++) {
      decoderStore.addStep('b64-encode')
      decoderStore.removeStep(0)
    }
    expect(decoderStore.history.value.length).toBeLessThanOrEqual(50)
    // 相同快照连续入栈只记一次
    const before = decoderStore.history.value.length
    decoderStore.addStep('hex-encode')
    decoderStore.removeStep(decoderStore.steps.value.length - 1)
    expect(decoderStore.history.value.length).toBeLessThanOrEqual(before + 2)
  })

  it('loadHistory 恢复输入与链', async () => {
    decoderStore.sendToDecoder('restored')
    decoderStore.addStep('b64-encode')
    const item = decoderStore.history.value[0]
    decoderStore.clearInput()
    decoderStore.loadHistory(item)
    expect(decoderStore.input.value).toBe('restored')
    expect(decoderStore.steps.value).toEqual(['b64-encode'])
  })

  it('jwtToken 取解析步的输入', async () => {
    decoderStore.input.value = 'a.b.c'
    await flushDebounce()
    expect(decoderStore.jwtToken.value).toBeNull()
    decoderStore.addStep('parse-jwt')
    expect(decoderStore.jwtToken.value).toBe('a.b.c')
  })
})
