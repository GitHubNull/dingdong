/**
 * 动态组件组合式函数
 * 提供动态组件渲染和管理功能
 */

import { ref, reactive, computed, provide, inject, readonly, type Ref, type InjectionKey } from 'vue'
import { ComponentRegistry, defaultRegistry, type ComponentDefinition } from '../components/dynamic/ComponentRegistry'

// 动态组件配置接口
export interface DynamicComponentConfig {
  component: string
  props?: Record<string, any>
  attrs?: Record<string, any>
  events?: Record<string, string | Function>
  slots?: Record<string, string | DynamicComponentConfig>
  children?: DynamicComponentConfig[]
  style?: Record<string, any> | string
  class?: string | string[] | Record<string, boolean>
  if?: string | boolean
  show?: string | boolean
  for?: {
    items: string
    item: string
    index?: string
    key?: string
  }
}

// 布局配置接口
export interface LayoutConfig {
  type: 'grid' | 'flex' | 'absolute' | 'stack'
  direction?: 'row' | 'column'
  wrap?: boolean
  gap?: number | string
  align?: 'start' | 'center' | 'end' | 'stretch'
  justify?: 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly'
  columns?: number | string
  rows?: number | string
  areas?: string[]
}

// 页面配置接口
export interface PageConfig {
  id: string
  title: string
  layout: LayoutConfig
  components: DynamicComponentConfig[]
  data?: Record<string, any>
  computed?: Record<string, string>
  methods?: Record<string, string>
  lifecycle?: {
    mounted?: string
    unmounted?: string
    updated?: string
  }
}

// 注入键
export const ComponentRegistryKey: InjectionKey<ComponentRegistry> = Symbol('ComponentRegistry')
export const DynamicContextKey: InjectionKey<Ref<Record<string, any>>> = Symbol('DynamicContext')

export interface UseDynamicComponentsOptions {
  registry?: ComponentRegistry
  initialContext?: Record<string, any>
}

export function useDynamicComponents(options: UseDynamicComponentsOptions = {}) {
  const {
    registry = defaultRegistry,
    initialContext = {}
  } = options

  // 状态
  const context = ref<Record<string, any>>(initialContext)
  const pages = reactive<Map<string, PageConfig>>(new Map())
  const currentPageId = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  // 计算属性
  const currentPage = computed(() => {
    return currentPageId.value ? pages.get(currentPageId.value) : null
  })

  const availableComponents = computed(() => {
    return registry.getAll()
  })

  const componentsByCategory = computed(() => {
    const categories: Record<string, ComponentDefinition[]> = {}
    registry.getCategories().forEach(category => {
      categories[category] = registry.getByCategory(category)
    })
    return categories
  })

  // 提供注册表和上下文
  provide(ComponentRegistryKey, registry)
  provide(DynamicContextKey, context)

  // 方法
  const updateContext = (newContext: Record<string, any>) => {
    Object.assign(context.value, newContext)
  }

  const setContext = (newContext: Record<string, any>) => {
    context.value = newContext
  }

  const getContext = () => {
    return context.value
  }

  const addPage = (page: PageConfig) => {
    pages.set(page.id, page)
  }

  const removePage = (pageId: string) => {
    pages.delete(pageId)
    if (currentPageId.value === pageId) {
      currentPageId.value = null
    }
  }

  const setCurrentPage = (pageId: string) => {
    if (pages.has(pageId)) {
      currentPageId.value = pageId
    }
  }

  const loadPageFromConfig = async (configUrl: string) => {
    loading.value = true
    error.value = null

    try {
      const response = await fetch(configUrl)
      if (!response.ok) {
        throw new Error(`Failed to load page config: ${response.statusText}`)
      }

      const pageConfig: PageConfig = await response.json()
      addPage(pageConfig)
      setCurrentPage(pageConfig.id)

      // 初始化页面数据
      if (pageConfig.data) {
        updateContext(pageConfig.data)
      }

      return pageConfig
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      throw err
    } finally {
      loading.value = false
    }
  }

  const savePageConfig = async (pageId: string, saveUrl: string) => {
    const page = pages.get(pageId)
    if (!page) {
      throw new Error(`Page ${pageId} not found`)
    }

    try {
      const response = await fetch(saveUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(page)
      })

      if (!response.ok) {
        throw new Error(`Failed to save page config: ${response.statusText}`)
      }

      return await response.json()
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      throw err
    }
  }

  const createComponent = (config: DynamicComponentConfig): DynamicComponentConfig => {
    return {
      ...config,
      props: config.props || {},
      attrs: config.attrs || {},
      events: config.events || {},
      children: config.children || []
    }
  }

  const addComponent = (pageId: string, component: DynamicComponentConfig, index?: number) => {
    const page = pages.get(pageId)
    if (!page) return false

    if (index !== undefined) {
      page.components.splice(index, 0, component)
    } else {
      page.components.push(component)
    }

    return true
  }

  const removeComponent = (pageId: string, index: number) => {
    const page = pages.get(pageId)
    if (!page || index < 0 || index >= page.components.length) return false

    page.components.splice(index, 1)
    return true
  }

  const updateComponent = (pageId: string, index: number, updates: Partial<DynamicComponentConfig>) => {
    const page = pages.get(pageId)
    if (!page || index < 0 || index >= page.components.length) return false

    Object.assign(page.components[index], updates)
    return true
  }

  const moveComponent = (pageId: string, fromIndex: number, toIndex: number) => {
    const page = pages.get(pageId)
    if (!page || fromIndex < 0 || fromIndex >= page.components.length) return false

    const component = page.components.splice(fromIndex, 1)[0]
    page.components.splice(toIndex, 0, component)
    return true
  }

  const searchComponents = (query: string) => {
    return registry.search(query)
  }

  const validateComponent = (config: DynamicComponentConfig): { valid: boolean; errors: string[] } => {
    const errors: string[] = []

    if (!config.component) {
      errors.push('Component name is required')
    } else if (!registry.has(config.component)) {
      errors.push(`Component '${config.component}' is not registered`)
    }

    // 验证属性
    if (config.props) {
      const componentDef = registry.getDefinition(config.component)
      if (componentDef?.props) {
        Object.keys(config.props).forEach(prop => {
          if (!componentDef.props![prop]) {
            errors.push(`Unknown prop '${prop}' for component '${config.component}'`)
          }
        })
      }
    }

    // 验证子组件
    if (config.children) {
      config.children.forEach((child, index) => {
        const childValidation = validateComponent(child)
        if (!childValidation.valid) {
          errors.push(`Child component ${index}: ${childValidation.errors.join(', ')}`)
        }
      })
    }

    return {
      valid: errors.length === 0,
      errors
    }
  }

  const generateLayoutStyles = (layout: LayoutConfig): Record<string, any> => {
    const styles: Record<string, any> = {}

    switch (layout.type) {
      case 'flex':
        styles.display = 'flex'
        styles.flexDirection = layout.direction || 'row'
        styles.flexWrap = layout.wrap ? 'wrap' : 'nowrap'
        styles.alignItems = layout.align || 'stretch'
        styles.justifyContent = layout.justify || 'start'
        break

      case 'grid':
        styles.display = 'grid'
        if (layout.columns) styles.gridTemplateColumns = typeof layout.columns === 'number' 
          ? `repeat(${layout.columns}, 1fr)` 
          : layout.columns
        if (layout.rows) styles.gridTemplateRows = typeof layout.rows === 'number'
          ? `repeat(${layout.rows}, 1fr)`
          : layout.rows
        if (layout.areas) styles.gridTemplateAreas = layout.areas.map(area => `"${area}"`).join(' ')
        break

      case 'absolute':
        styles.position = 'relative'
        break

      case 'stack':
        styles.display = 'flex'
        styles.flexDirection = 'column'
        break
    }

    if (layout.gap) {
      styles.gap = typeof layout.gap === 'number' ? `${layout.gap}px` : layout.gap
    }

    return styles
  }

  const clonePage = (sourcePageId: string, newPageId: string, newTitle?: string): boolean => {
    const sourcePage = pages.get(sourcePageId)
    if (!sourcePage) return false

    const clonedPage: PageConfig = {
      ...sourcePage,
      id: newPageId,
      title: newTitle || `${sourcePage.title} (Copy)`,
      components: JSON.parse(JSON.stringify(sourcePage.components))
    }

    addPage(clonedPage)
    return true
  }

  return {
    // 状态
    context: readonly(context),
    pages: readonly(pages),
    currentPageId: readonly(currentPageId),
    loading: readonly(loading),
    error: readonly(error),

    // 计算属性
    currentPage,
    availableComponents,
    componentsByCategory,

    // 方法
    updateContext,
    setContext,
    getContext,
    addPage,
    removePage,
    setCurrentPage,
    loadPageFromConfig,
    savePageConfig,
    createComponent,
    addComponent,
    removeComponent,
    updateComponent,
    moveComponent,
    searchComponents,
    validateComponent,
    generateLayoutStyles,
    clonePage
  }
}

// 在子组件中使用的Hook
export function useComponentRegistry() {
  const registry = inject(ComponentRegistryKey)
  if (!registry) {
    throw new Error('ComponentRegistry not provided')
  }
  return registry
}

export function useDynamicContext() {
  const context = inject(DynamicContextKey)
  if (!context) {
    throw new Error('DynamicContext not provided')
  }
  return context
}