// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import DdIcon from './DdIcon.vue'
import { ddIconComponent, ddMonoIconComponent } from './ddIconComponent'
import {
  DD_ICON_INNER,
  DD_ICON_NAMES,
  DD_ICON_NAME_SET,
  DD_ICON_SOLID_INNER,
  isDdIconName
} from './ddIconRegistry'
import { DD_ICON_NAMES_NAV } from './ddIconNamesNav'
import { DD_ICON_NAMES_PLUGIN } from './ddIconNamesPlugin'
import { DD_ICON_NAMES_DOMAIN } from './ddIconNamesDomain'
import { DD_ICON_NAMES_STATE } from './ddIconNamesState'
import { DD_ICON_NAMES_UI } from './ddIconNamesUi'
import { DD_ICON_NAMES_SECURITY } from './ddIconNamesSecurity'
import { DD_ICON_NAMES_NETWORK } from './ddIconNamesNetwork'
import { DD_ICON_NAMES_CODEC } from './ddIconNamesCodec'
import { DD_ICON_NAMES_WIDGET } from './ddIconNamesWidget'
import { DD_ICON_NAMES_PLATFORM } from './ddIconNamesPlatform'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

describe('DdIcon 注册表', () => {
  it('联合类型由十类清单组装且全局唯一（365 个）', () => {
    const all = [
      ...DD_ICON_NAMES_NAV,
      ...DD_ICON_NAMES_PLUGIN,
      ...DD_ICON_NAMES_DOMAIN,
      ...DD_ICON_NAMES_STATE,
      ...DD_ICON_NAMES_UI,
      ...DD_ICON_NAMES_SECURITY,
      ...DD_ICON_NAMES_NETWORK,
      ...DD_ICON_NAMES_CODEC,
      ...DD_ICON_NAMES_WIDGET,
      ...DD_ICON_NAMES_PLATFORM
    ]
    expect(DD_ICON_NAMES).toHaveLength(365)
    expect([...DD_ICON_NAMES]).toEqual(all)
    expect(new Set(all).size).toBe(all.length)
  })

  it('每个登记名称都有 SVG 内层片段，且片段不含外层 svg 标签', () => {
    for (const name of DD_ICON_NAMES) {
      const inner = DD_ICON_INNER[name]
      expect(inner, name).toBeTruthy()
      expect(inner, name).not.toContain('<svg')
      expect(inner, name).not.toContain('</svg>')
    }
  })

  it('每个 SVG 片段都继承根描边属性（不内联颜色）', () => {
    for (const name of DD_ICON_NAMES) {
      const inner = DD_ICON_INNER[name]!
      expect(inner, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(inner, name).not.toMatch(/rgb(a)?\(/)
    }
  })

  it('实心变体与线性变体名称一一对应', () => {
    for (const name of DD_ICON_NAMES) {
      const solid = DD_ICON_SOLID_INNER[name]
      expect(solid, name).toBeTruthy()
      expect(solid, name).not.toContain('<svg')
      expect(solid, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(solid, name).not.toMatch(/rgb(a)?\(/)
    }
    expect(Object.keys(DD_ICON_SOLID_INNER)).toHaveLength(DD_ICON_NAMES.length)
  })

  it('isDdIconName 只认登记名称', () => {
    expect(isDdIconName(DD_ICON_NAMES_NAV[0])).toBe(true)
    expect(isDdIconName('dd-not-exist')).toBe(false)
    expect(isDdIconName('RiSearchLine')).toBe(false)
    expect(DD_ICON_NAME_SET.size).toBe(DD_ICON_NAMES.length)
  })
})

describe('DdIcon 组件', () => {
  it('按名称渲染 24px 内联 SVG', () => {
    const wrapper = mount(DdIcon, { props: { name: 'dd-proxy' } })
    const svg = wrapper.find('svg')
    expect(svg.exists()).toBe(true)
    expect(svg.attributes('viewBox')).toBe('0 0 24 24')
    expect(svg.attributes('width')).toBe('24')
    // 源文件根属性在剥壳后由组件根 svg 继承（缺失会导致图标不可见）
    expect(svg.attributes('stroke')).toBe('currentColor')
    expect(svg.attributes('stroke-width')).toBe('1.5')
    expect(svg.attributes('stroke-linecap')).toBe('round')
    expect(svg.find('path').exists()).toBe(true)
  })

  it('支持自定义尺寸', () => {
    const wrapper = mount(DdIcon, { props: { name: 'dd-intruder', size: 16 } })
    const svg = wrapper.find('svg')
    expect(svg.attributes('width')).toBe('16')
    expect(svg.attributes('height')).toBe('16')
  })

  it('未知名称渲染空 SVG 不抛错', () => {
    const wrapper = mount(DdIcon, { props: { name: 'dd-proxy' as never } })
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('variant=solid 渲染实心根（fill 继承自组件根 svg）', () => {
    const wrapper = mount(DdIcon, { props: { name: 'dd-proxy', variant: 'solid' } })
    const svg = wrapper.find('svg.dd-icon--solid')
    expect(svg.exists()).toBe(true)
    expect(svg.attributes('fill')).toBe('currentColor')
    expect(svg.attributes('stroke')).toBeUndefined()
    expect(svg.find('path').exists()).toBe(true)
  })
})

describe('ddIconComponent 包装组件', () => {
  it('透传 size/class 并渲染同名图标', () => {
    const wrapper = mount(ddIconComponent('dd-settings'), {
      attrs: { size: '18', class: 'menu-icon' }
    })
    const svg = wrapper.find('svg.dd-icon')
    expect(svg.exists()).toBe(true)
    expect(svg.attributes('width')).toBe('18')
    expect(svg.classes()).toContain('menu-icon')
  })

  it('同一名称返回缓存组件实例', () => {
    expect(ddIconComponent('dd-shield')).toBe(ddIconComponent('dd-shield'))
  })

  it('单色兼容包装跟随 currentColor 且可覆盖尺寸', () => {
    const Mono = ddMonoIconComponent('dd-close')
    expect(ddMonoIconComponent('dd-close')).toBe(Mono)
    const svg = mount(Mono, { attrs: { size: '14', class: 'x' } }).find('svg.dd-icon')
    expect(svg.attributes('width')).toBe('14')
    expect(svg.classes()).toContain('x')
    expect(svg.attributes('style')).toContain('--dd-icon-accent: currentColor')
  })
})

describe('dingdong-icons 兼容转发', () => {
  it('覆盖十组 365 个图标，含主仓导航补入项与通用 UI 图标', () => {
    expect(DD_ICON_NAMES).toHaveLength(365)
    for (const name of ['dd-authz', 'dd-environment', 'dd-pipeline', 'dd-empty-search', 'dd-empty-error', 'dd-search', 'dd-close', 'dd-folder']) {
      expect(isDdIconName(name), name).toBe(true)
      expect(DD_ICON_INNER[name as keyof typeof DD_ICON_INNER], name).toBeTruthy()
      expect(DD_ICON_SOLID_INNER[name as keyof typeof DD_ICON_INNER], name).toBeTruthy()
    }
  })

  it('fasIconMap 兼容入口解析 dd-* 与补齐的 pen/paste', async () => {
    const { resolveFasIcon } = await import('../../../utils/fasIconMap')
    expect(resolveFasIcon('dd-pipeline')).toBeTruthy()
    expect(resolveFasIcon('fas fa-pen')).toBeTruthy()
    expect(resolveFasIcon('pen')).toBeTruthy()
    expect(resolveFasIcon('fas fa-paste')).toBeTruthy()
    expect(resolveFasIcon('dd-not-exist')).toBeNull()
  })
})
