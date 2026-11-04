import { describe, it, expect } from 'vitest'
import { urlFullEncode, urlComponentEncode, urlDecodeToBytes } from './url'
import { htmlEntityEncode, htmlEntityDecode } from './html'
import { dataToText } from './types'

describe('url 编码', () => {
  it('全编码仅保留字母数字', () => {
    expect(urlFullEncode('a b&c=d')).toBe('a%20b%26c%3Dd')
    expect(urlFullEncode("a-b_c.d~e")).toBe('a%2Db%5Fc%2Ed%7Ee')
  })

  it('全编码 UTF-8 多字节', () => {
    expect(urlFullEncode('中')).toBe('%E4%B8%AD')
  })

  it('组件编码等价 encodeURIComponent', () => {
    expect(urlComponentEncode('a b&c=d')).toBe('a%20b%26c%3Dd')
    expect(urlComponentEncode("a-b_c.d")).toBe('a-b_c.d')
    expect(urlComponentEncode('中')).toBe('%E4%B8%AD')
  })
})

describe('url 解码', () => {
  it('round-trip 全编码', () => {
    const text = '叮咚 a&b=c+d'
    const decoded = urlDecodeToBytes(urlFullEncode(text))
    expect(new TextDecoder().decode(decoded)).toBe(text)
  })

  it('round-trip 组件编码', () => {
    const text = 'Hello 世界!'
    expect(new TextDecoder().decode(urlDecodeToBytes(urlComponentEncode(text)))).toBe(text)
  })

  it("加号保持原义", () => {
    expect(new TextDecoder().decode(urlDecodeToBytes('a+b'))).toBe('a+b')
  })

  it('非法 % 序列抛错', () => {
    expect(() => urlDecodeToBytes('%ZZ')).toThrow('非法的 % 转义')
    expect(() => urlDecodeToBytes('%2')).toThrow('非法的 % 转义')
    expect(() => urlDecodeToBytes('100%')).toThrow('非法的 % 转义')
  })

  it('纯文本原样通过', () => {
    expect(new TextDecoder().decode(urlDecodeToBytes('abc'))).toBe('abc')
  })
})

describe('html 实体', () => {
  it('编码五个保留字符', () => {
    expect(htmlEntityEncode(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;')
  })

  it('编码非 ASCII 为数字实体', () => {
    expect(htmlEntityEncode('中🔔')).toBe('&#x4E2D;&#x1F514;')
  })

  it('解码命名实体', () => {
    expect(htmlEntityDecode('&lt;a&gt;&amp;&quot;&apos;')).toBe(`<a>&"'`)
    expect(htmlEntityDecode('&copy;&nbsp;x')).toBe('© x')
  })

  it('解码数字实体', () => {
    expect(htmlEntityDecode('&#x4E2D;&#x1F514;')).toBe('中🔔')
    expect(htmlEntityDecode('&#20013;')).toBe('中')
  })

  it('未知名称原样保留', () => {
    expect(htmlEntityDecode('&unknown;')).toBe('&unknown;')
  })

  it('非法码点原样保留', () => {
    expect(htmlEntityDecode('&#xD800;')).toBe('&#xD800;')
    expect(htmlEntityDecode('&#x110000;')).toBe('&#x110000;')
  })

  it('round-trip 混合', () => {
    const text = `<b>&"中</b>`
    expect(htmlEntityDecode(htmlEntityEncode(text))).toBe(text)
  })
})

describe('html 与 latin1 字节映射', () => {
  it('bytes 中间态经 dataToText 不丢字节', () => {
    const bytes = Uint8Array.from([0x48, 0x69, 0xff])
    expect(dataToText({ kind: 'bytes', bytes })).toBe('Hiÿ')
  })
})
