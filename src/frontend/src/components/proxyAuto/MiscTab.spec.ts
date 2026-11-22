// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import { defaultProxyAutoMiscConfig } from '@/services/api'
import MiscTab from './MiscTab.vue'

const mountTab = (misc = defaultProxyAutoMiscConfig()) =>
  mount(MiscTab, {
    props: { misc },
    global: { plugins: [i18n] }
  })

describe('MiscTab', () => {
  it('渲染全部 misc 开关与两条只读说明', () => {
    const wrapper = mountTab()
    const rows = wrapper.findAll('.switch-row')
    // 10 个开关 + keep-alive / Accept-Encoding / 上行 HTTP1.0 三条只读说明。
    expect(rows).toHaveLength(13)
    expect(wrapper.findAll('.readonly-tag')).toHaveLength(3)
    expect(wrapper.text()).toContain('回客户端响应使用 HTTP/1.0')
    expect(wrapper.text()).toContain('不发送条目到代理历史')
  })

  it('切换开关时发出整份 misc 更新', async () => {
    const wrapper = mountTab()
    const switches = wrapper.findAllComponents({ name: 'GSwitch' })
    expect(switches.length).toBe(10)
    await switches[0]!.vm.$emit('update:modelValue', true)
    const events = wrapper.emitted('update:misc')
    expect(events).toBeTruthy()
    const payload = events![0]![0] as ReturnType<typeof defaultProxyAutoMiscConfig>
    expect(payload.http10ResponsesToClient).toBe(true)
    expect(payload.stripProxyHeaders).toBe(true)
  })

  it('Burp 默认值：Connection 头/剥 Proxy-*/剥 WS 扩展/解压响应默认开', () => {
    const misc = defaultProxyAutoMiscConfig()
    expect(misc.setConnectionHeaderOnRequests).toBe(true)
    expect(misc.stripProxyHeaders).toBe(true)
    expect(misc.stripWebsocketExtensions).toBe(true)
    expect(misc.unpackResponses).toBe(true)
    expect(misc.unpackRequests).toBe(false)
    expect(misc.skipProxyHistory).toBe(false)
  })
})
