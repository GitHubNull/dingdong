// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import GSplitter from 'dingdong-ui/components/layout/GSplitter.vue'
import AppSplitter from './AppSplitter.vue'

function mountSplitter(props: Record<string, unknown> = {}) {
  return mount(AppSplitter, {
    props: {
      defaultSplit: 40,
      minPercent: 20,
      maxPercent: 80,
      ...props
    },
    slots: {
      first: '<div class="first-slot">first</div>',
      second: '<div class="second-slot">second</div>'
    }
  })
}

function splitProp(wrapper: ReturnType<typeof mountSplitter>): number {
  return Number(wrapper.findComponent(GSplitter).props('split'))
}

beforeEach(() => {
  localStorage.clear()
})

describe('AppSplitter', () => {
  it('无持久化/旧键时回退默认比例并传递分区内容', () => {
    const wrapper = mountSplitter()
    expect(splitProp(wrapper)).toBe(40)
    expect(wrapper.find('.first-slot').exists()).toBe(true)
    expect(wrapper.find('.second-slot').exists()).toBe(true)
    expect(wrapper.findComponent(GSplitter).props('persistent')).toBe(false)
  })

  it('读取新键并在 resize-end 写回百分比', async () => {
    localStorage.setItem('test:mock:left', '64')
    const wrapper = mountSplitter({
      persistentKey: 'test:mock:left',
      legacyKey: 'dingdong_mock_layout'
    })
    expect(splitProp(wrapper)).toBe(64)

    wrapper.findComponent(GSplitter).vm.$emit('resize-end', 72.5)
    await wrapper.vm.$nextTick()

    expect(localStorage.getItem('test:mock:left')).toBe('72.5')
    expect(wrapper.emitted('resize-end')?.at(-1)).toEqual([72.5])
  })

  it('首次挂载迁移单轴旧 JSON 键：写新键并清理旧键', () => {
    localStorage.setItem('dingdong_mock_layout', JSON.stringify({ leftWidth: 55, topHeight: 50 }))
    const wrapper = mountSplitter({
      persistentKey: 'dingdong_split:mock:left',
      legacyKey: 'dingdong_mock_layout',
      legacyField: 'leftWidth'
    })

    expect(splitProp(wrapper)).toBe(55)
    expect(localStorage.getItem('dingdong_split:mock:left')).toBe('55')
    expect(localStorage.getItem('dingdong_mock_layout')).toBeNull()
  })

  it('旧键越界或非法 JSON 时回退默认比例', () => {
    localStorage.setItem('legacy-out-of-range', JSON.stringify({ leftWidth: 99, topHeight: 1 }))
    const outOfRange = mountSplitter({
      persistentKey: 'new:out-range',
      legacyKey: 'legacy-out-of-range'
    })
    expect(splitProp(outOfRange)).toBe(40)
    expect(localStorage.getItem('new:out-range')).toBeNull()

    localStorage.setItem('legacy-broken', '{not json')
    const broken = mountSplitter({
      persistentKey: 'new:broken',
      legacyKey: 'legacy-broken'
    })
    expect(splitProp(broken)).toBe(40)
    expect(localStorage.getItem('new:broken')).toBeNull()
  })

  it('双轴共享旧键：先迁出本轴字段并保留另一轴，全部迁完后删除旧键', () => {
    localStorage.setItem('dingdong_repeater_layout', JSON.stringify({ leftWidth: 60, topHeight: 30 }))
    mountSplitter({
      layout: 'horizontal',
      persistentKey: 'dingdong_split:repeater:left',
      legacyKey: 'dingdong_repeater_layout',
      legacyField: 'leftWidth',
      legacyShared: true
    })
    expect(localStorage.getItem('dingdong_split:repeater:left')).toBe('60')
    expect(JSON.parse(localStorage.getItem('dingdong_repeater_layout') || '{}')).toEqual({
      topHeight: 30
    })

    const vertical = mountSplitter({
      layout: 'vertical',
      defaultSplit: 50,
      persistentKey: 'dingdong_split:repeater:top',
      legacyKey: 'dingdong_repeater_layout',
      legacyField: 'topHeight',
      legacyShared: true
    })
    expect(splitProp(vertical)).toBe(30)
    expect(localStorage.getItem('dingdong_split:repeater:top')).toBe('30')
    expect(localStorage.getItem('dingdong_repeater_layout')).toBeNull()
  })

  it('受控模式透传 update:split 而不覆盖父级值', async () => {
    const wrapper = mountSplitter({ split: 45 })
    expect(splitProp(wrapper)).toBe(45)

    wrapper.findComponent(GSplitter).vm.$emit('update:split', 58)
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:split')?.at(-1)).toEqual([58])
    expect(splitProp(wrapper)).toBe(45)
  })

  it('按布局计算像素约束并随容器尺寸换算百分比上下限', async () => {
    const wrapper = mountSplitter({
      minPercent: 20,
      maxPercent: 70,
      minSize: 100
    })
    Object.defineProperty(wrapper.element, 'clientWidth', {
      configurable: true,
      get: () => 1000
    })
    window.dispatchEvent(new Event('resize'))
    await wrapper.vm.$nextTick()

    const splitter = wrapper.findComponent(GSplitter)
    expect(splitter.props('minSize')).toBe(200)
    expect(splitter.props('maxSize')).toBe(700)
  })
})
