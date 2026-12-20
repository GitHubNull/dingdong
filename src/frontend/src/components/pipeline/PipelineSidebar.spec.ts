// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import {
  defaultGraph,
  defaultPipelineConfig,
  type HookPoint,
  type PipelineConfig
} from '@/services/api/pipelineTypes'
import PipelineSidebar from './PipelineSidebar.vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    locale: { value: 'zh-CN' }
  }),
  // graphBoundary 经 @/i18n 模块级调用 createI18n（调试节点默认名）。
  createI18n: () => ({
    global: {
      t: (key: string, params?: Record<string, unknown>) =>
        params ? `${key}:${JSON.stringify(params)}` : key,
      locale: { value: 'zh-CN' }
    },
    install: () => {}
  })
}))

const mocks = vi.hoisted(() => ({
  config: null as unknown as import('vue').Ref<PipelineConfig>,
  selectedGraphId: null as unknown as import('vue').Ref<string>,
  selectGraph: vi.fn()
}))

vi.mock('@/stores/pipeline', async () => {
  const { computed, ref } = await import('vue')
  const config = ref(defaultPipelineConfig())
  const selectedGraphId = ref('')
  mocks.config = config
  mocks.selectedGraphId = selectedGraphId
  return {
    pipelineStore: {
      config,
      selectedGraphId,
      selectedGraph: computed(
        () => config.value.graphs.find((graph) => graph.id === selectedGraphId.value) ?? null
      ),
      graphsByHook: (hook: HookPoint) => config.value.graphs.filter((graph) => graph.hook === hook),
      selectGraph: (id: string) => {
        mocks.selectGraph(id)
        selectedGraphId.value = id
      }
    }
  }
})

vi.mock('@/stores/pipelineUi', async () => {
  const { reactive } = await import('vue')
  return {
    pipelineUi: {
      prefs: reactive({
        leftCollapsed: false,
        rightCollapsed: false,
        showMinimap: true,
        graphsCollapsed: false,
        collapsedHooks: {}
      }),
      toggleGraphs: vi.fn(),
      toggleHook: vi.fn(),
      setAllHooksCollapsed: vi.fn()
    }
  }
})

function seedGraphs(): PipelineConfig {
  const config = defaultPipelineConfig()
  const a = defaultGraph('preSend')
  a.id = 'g-a'
  a.name = '发送前-1'
  const b = defaultGraph('preSend')
  b.id = 'g-b'
  b.name = '发送前-2'
  const c = defaultGraph('preDisplay')
  c.id = 'g-c'
  c.name = 'AES解密展示'
  config.graphs.push(a, b, c)
  return config
}

function mountSidebar() {
  return mount(PipelineSidebar, {
    global: {
      stubs: {
        teleport: true,
        transition: true,
        GTooltip: { template: '<span class="g-tooltip-stub"><slot name="content" /><slot /></span>' },
        PipelineGraphManager: true
      }
    }
  })
}

describe('PipelineSidebar 组内图删除', () => {
  beforeEach(() => {
    mocks.config.value = seedGraphs()
    mocks.selectedGraphId.value = 'g-c'
    mocks.selectGraph.mockClear()
  })

  it('每个组内条目都有删除按钮，点击只弹确认框且不触发选中', async () => {
    const wrapper = mountSidebar()
    const deleteButtons = wrapper.findAll('.graph-delete')
    expect(deleteButtons).toHaveLength(3)
    expect(deleteButtons[0].attributes('aria-label')).toBe('pipeline.graph.delete 发送前-1')

    await deleteButtons[0].trigger('click')
    expect(mocks.selectGraph).not.toHaveBeenCalled()
    expect(mocks.selectedGraphId.value).toBe('g-c')
    expect(mocks.config.value.graphs).toHaveLength(3)
    expect(wrapper.find('.g-confirm').exists()).toBe(true)
    expect(wrapper.find('.g-confirm__description').text()).toContain('"name":"发送前-1"')
  })

  it('取消确认保留图，确认删除选中图后回退选中相邻图', async () => {
    const wrapper = mountSidebar()
    const target = wrapper.find('[aria-label="pipeline.graph.delete AES解密展示"]')

    await target.trigger('click')
    await wrapper.find('.g-confirm__button--cancel').trigger('click')
    expect(mocks.config.value.graphs).toHaveLength(3)
    expect(wrapper.find('.g-confirm').exists()).toBe(false)

    await target.trigger('click')
    await wrapper.find('.g-confirm__button--confirm').trigger('click')
    expect(mocks.config.value.graphs.map((graph) => graph.id)).toEqual(['g-a', 'g-b'])
    expect(mocks.selectGraph).toHaveBeenCalledWith('g-b')
    expect(mocks.selectedGraphId.value).toBe('g-b')
    expect(wrapper.find('.g-confirm').exists()).toBe(false)
  })

  it('删除未选中的图不改变当前选中态', async () => {
    const wrapper = mountSidebar()
    await wrapper.find('[aria-label="pipeline.graph.delete 发送前-1"]').trigger('click')
    await wrapper.find('.g-confirm__button--confirm').trigger('click')

    expect(mocks.config.value.graphs.map((graph) => graph.id)).toEqual(['g-b', 'g-c'])
    expect(mocks.selectGraph).not.toHaveBeenCalled()
    expect(mocks.selectedGraphId.value).toBe('g-c')
  })

  it('双击组内图名行内重命名：Enter 去空格提交、空名不生效、Esc 取消', async () => {
    const wrapper = mountSidebar()
    const nameEl = () => wrapper.findAll('.graph-name')[0]

    await nameEl().trigger('dblclick')
    const input = wrapper.find('.rename-input')
    expect(input.exists()).toBe(true)
    expect((input.element as HTMLInputElement).value).toBe('发送前-1')
    expect(mocks.selectGraph).not.toHaveBeenCalled()

    await input.setValue('  登录加密链路  ')
    await input.trigger('keydown.enter')
    expect(mocks.config.value.graphs[0].name).toBe('登录加密链路')
    expect(wrapper.find('.rename-input').exists()).toBe(false)

    await nameEl().trigger('dblclick')
    await wrapper.find('.rename-input').setValue('   ')
    await wrapper.find('.rename-input').trigger('keydown.enter')
    expect(mocks.config.value.graphs[0].name).toBe('登录加密链路')

    await nameEl().trigger('dblclick')
    await wrapper.find('.rename-input').setValue('不应生效')
    await wrapper.find('.rename-input').trigger('keydown.esc')
    expect(mocks.config.value.graphs[0].name).toBe('登录加密链路')
    expect(wrapper.find('.rename-input').exists()).toBe(false)
  })

  it('长图名悬停提示含完整图名与双击重命名提示，且失焦提交重命名', async () => {
    const longName = '订单中心-支付回调请求体国密SM4解密与字段提取展示流水线'
    mocks.config.value.graphs[0].name = longName
    const wrapper = mountSidebar()
    expect(wrapper.findAll('.graph-tip-name')[0].text()).toBe(longName)
    expect(wrapper.findAll('.graph-tip-hint')[0].text()).toBe('pipeline.graph.renameHint')

    await wrapper.findAll('.graph-name')[0].trigger('dblclick')
    const input = wrapper.find('.rename-input')
    await input.setValue('订单支付解密')
    await input.trigger('blur')
    expect(mocks.config.value.graphs[0].name).toBe('订单支付解密')
    expect(wrapper.find('.rename-input').exists()).toBe(false)
  })
})
