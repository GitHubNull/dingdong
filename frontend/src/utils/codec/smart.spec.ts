import { describe, it, expect } from 'vitest'
import { smartDetectSteps, smartPreview, SMART_MAX_ITERATIONS } from './smart'
import { textData, bytesData, dataToText } from './types'
import { bytesToBase64, bytesToBase64Url } from './base'
import { gzipEncode } from './compress'
import { urlFullEncode } from './url'
import { codecSteps, getStep, CATEGORY_LABELS } from './registry'
import type { CodecStepDef } from './types'

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function runChain(initialText: string, ids: string[]): string {
  let data = textData(initialText)
  for (const id of ids) {
    data = getStep(id)!.run(data)
  }
  return dataToText(data)
}

describe('smartDetectSteps', () => {
  it('识别单层 base64', () => {
    const encoded = bytesToBase64(utf8('hello world'))
    expect(smartDetectSteps(textData(encoded))).toEqual(['b64-decode'])
    expect(runChain(encoded, smartDetectSteps(textData(encoded)))).toBe('hello world')
  })

  it('识别嵌套 base64(url(utf8)) 链', () => {
    const inner = urlFullEncode('叮咚 key=value')
    const encoded = bytesToBase64(utf8(inner))
    const steps = smartDetectSteps(textData(encoded))
    expect(steps[steps.length - 1]).toBe('url-decode')
    expect(steps).toContain('b64-decode')
    expect(runChain(encoded, steps)).toBe('叮咚 key=value')
  })

  it('识别 gzip 数据', () => {
    const compressed = gzipEncode(utf8('compressed payload'))
    const steps = smartDetectSteps(bytesData(compressed))
    expect(steps).toEqual(['gzip-decode'])
    let data = bytesData(compressed)
    for (const id of steps) data = getStep(id)!.run(data)
    expect(dataToText(data)).toBe('compressed payload')
  })

  it('识别 unicode 转义', () => {
    const escaped = '\\u4e2d\\u6587\\u0061'
    expect(smartDetectSteps(textData(escaped))).toEqual(['unicode-decode'])
  })

  it('识别 html 实体', () => {
    expect(smartDetectSteps(textData('&lt;script&gt;alert(1)&lt;/script&gt;'))).toEqual(['html-decode'])
  })

  it('识别 base64url 包裹的 jwt', () => {
    const header = bytesToBase64Url(utf8('{"alg":"none"}'))
    const payload = bytesToBase64Url(utf8('{"sub":"1"}'))
    const token = `${header}.${payload}.`
    const steps = smartDetectSteps(textData(token))
    expect(steps).toEqual(['parse-jwt'])
  })

  it('纯文本无识别结果', () => {
    expect(smartDetectSteps(textData('just plain text, nothing encoded here'))).toEqual([])
    expect(smartDetectSteps(textData(''))).toEqual([])
  })

  it('迭代上限 8 次', () => {
    // 反复 base64 编码自身，每次都产生新输出
    let s = 'AAAAAAAA'
    for (let i = 0; i < 20; i++) s = bytesToBase64(utf8(s))
    const steps = smartDetectSteps(textData(s))
    expect(steps.length).toBeLessThanOrEqual(SMART_MAX_ITERATIONS)
    expect(steps.length).toBeGreaterThan(1)
  })

  it('低可打印率 base64 仍识别（二进制中间态）', () => {
    const binary = Uint8Array.from([0x01, 0x02, 0x03, 0xff, 0xfe, 0xfd, 0x10, 0x20])
    const encoded = bytesToBase64(binary)
    const steps = smartDetectSteps(textData(encoded))
    expect(steps).toEqual(['b64-decode'])
  })
})

describe('smartPreview', () => {
  it('返回步骤与输出', () => {
    const encoded = bytesToBase64(utf8('preview'))
    const preview = smartPreview(textData(encoded))
    expect(preview.steps).toEqual(['b64-decode'])
    expect(dataToText(preview.output!)).toBe('preview')
  })

  it('无识别时输出为 null', () => {
    expect(smartPreview(textData('plain')).output).toBeNull()
  })
})

describe('registry', () => {
  it('id 唯一', () => {
    const ids = codecSteps.map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('类别标签齐全', () => {
    const categories = new Set(codecSteps.map(s => s.category))
    for (const cat of ['encode', 'decode', 'hash', 'parse']) {
      expect(categories.has(cat as CodecStepDef['category'])).toBe(true)
      expect(CATEGORY_LABELS[cat as CodecStepDef['category']]).toBeTruthy()
    }
  })

  it('编码与解码步骤成对存在', () => {
    for (const id of ['b64', 'b64url', 'hex', 'unicode', 'qp', 'gzip', 'zlib', 'deflate']) {
      expect(getStep(`${id}-encode`)).toBeTruthy()
      expect(getStep(`${id}-decode`)).toBeTruthy()
    }
  })

  it('哈希步骤输出大写十六进制文本', () => {
    const result = getStep('hash-md5')!.run(textData('abc'))
    expect(result.kind).toBe('text')
    if (result.kind === 'text') {
      expect(result.text).toMatch(/^[0-9A-F]{32}$/)
    }
  })

  it('未知 id 返回 undefined', () => {
    expect(getStep('nope')).toBeUndefined()
  })

  it('base64 解码二进制输出 bytes 态', () => {
    const binary = Uint8Array.from([0xff, 0xfe, 0xfd])
    const encoded = bytesToBase64Url(binary)
    const result = getStep('b64url-decode')!.run(textData(encoded))
    expect(result.kind).toBe('bytes')
  })

  it('jwt 解析步骤输出格式化文本', () => {
    const header = bytesToBase64Url(utf8('{"alg":"none"}'))
    const payload = bytesToBase64Url(utf8('{"sub":"1"}'))
    const result = getStep('parse-jwt')!.run(textData(`${header}.${payload}.sig`))
    expect(result.kind).toBe('text')
    if (result.kind === 'text') {
      expect(result.text).toContain('Header:')
    }
  })
})
