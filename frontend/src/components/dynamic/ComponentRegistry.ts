/**
 * 组件注册表
 * 管理动态组件的注册和解析
 */

import type { Component } from 'vue'

// 组件配置接口
export interface ComponentDefinition {
  name: string
  component: Component
  description?: string
  category?: string
  props?: Record<string, any>
  examples?: any[]
}

// 组件注册表类
export class ComponentRegistry {
  private components = new Map<string, ComponentDefinition>()
  private categories = new Map<string, ComponentDefinition[]>()

  /**
   * 注册组件
   */
  register(definition: ComponentDefinition): void {
    this.components.set(definition.name, definition)
    
    // 按类别分组
    const category = definition.category || 'default'
    if (!this.categories.has(category)) {
      this.categories.set(category, [])
    }
    this.categories.get(category)?.push(definition)
  }

  /**
   * 批量注册组件
   */
  registerBatch(definitions: ComponentDefinition[]): void {
    definitions.forEach(def => this.register(def))
  }

  /**
   * 获取组件
   */
  get(name: string): Component | undefined {
    return this.components.get(name)?.component
  }

  /**
   * 获取组件定义
   */
  getDefinition(name: string): ComponentDefinition | undefined {
    return this.components.get(name)
  }

  /**
   * 检查组件是否已注册
   */
  has(name: string): boolean {
    return this.components.has(name)
  }

  /**
   * 获取所有组件
   */
  getAll(): ComponentDefinition[] {
    return Array.from(this.components.values())
  }

  /**
   * 按类别获取组件
   */
  getByCategory(category: string): ComponentDefinition[] {
    return this.categories.get(category) || []
  }

  /**
   * 获取所有类别
   */
  getCategories(): string[] {
    return Array.from(this.categories.keys())
  }

  /**
   * 搜索组件
   */
  search(query: string): ComponentDefinition[] {
    const lowercaseQuery = query.toLowerCase()
    return this.getAll().filter(def => 
      def.name.toLowerCase().includes(lowercaseQuery) ||
      def.description?.toLowerCase().includes(lowercaseQuery) ||
      def.category?.toLowerCase().includes(lowercaseQuery)
    )
  }

  /**
   * 注销组件
   */
  unregister(name: string): boolean {
    const definition = this.components.get(name)
    if (!definition) return false

    this.components.delete(name)
    
    // 从类别中移除
    const category = definition.category || 'default'
    const categoryComponents = this.categories.get(category)
    if (categoryComponents) {
      const index = categoryComponents.findIndex(def => def.name === name)
      if (index !== -1) {
        categoryComponents.splice(index, 1)
      }
    }

    return true
  }

  /**
   * 清空注册表
   */
  clear(): void {
    this.components.clear()
    this.categories.clear()
  }

  /**
   * 获取组件映射（用于Vue provide）
   */
  getComponentMap(): Record<string, Component> {
    const map: Record<string, Component> = {}
    this.components.forEach((def, name) => {
      map[name] = def.component
    })
    return map
  }
}

// 默认注册表实例
export const defaultRegistry = new ComponentRegistry()

// 注册内置组件
export function registerBuiltinComponents(): void {
  // 基础组件
  defaultRegistry.register({
    name: 'div',
    component: 'div' as any,
    description: 'HTML div元素',
    category: 'html',
    props: {
      class: { type: String, description: 'CSS类名' },
      style: { type: [String, Object], description: '内联样式' }
    }
  })

  defaultRegistry.register({
    name: 'span',
    component: 'span' as any,
    description: 'HTML span元素',
    category: 'html'
  })

  defaultRegistry.register({
    name: 'button',
    component: 'button' as any,
    description: 'HTML按钮元素',
    category: 'html',
    props: {
      type: { type: String, default: 'button', description: '按钮类型' },
      disabled: { type: Boolean, description: '是否禁用' }
    }
  })

  defaultRegistry.register({
    name: 'input',
    component: 'input' as any,
    description: 'HTML输入元素',
    category: 'html',
    props: {
      type: { type: String, default: 'text', description: '输入类型' },
      value: { type: String, description: '输入值' },
      placeholder: { type: String, description: '占位符' }
    }
  })

  defaultRegistry.register({
    name: 'select',
    component: 'select' as any,
    description: 'HTML选择元素',
    category: 'html'
  })

  defaultRegistry.register({
    name: 'textarea',
    component: 'textarea' as any,
    description: 'HTML文本域元素',
    category: 'html',
    props: {
      value: { type: String, description: '文本值' },
      placeholder: { type: String, description: '占位符' },
      rows: { type: Number, description: '行数' }
    }
  })
}

// 注册自定义组件的辅助函数
export function registerRequestListComponents(_registry: ComponentRegistry = defaultRegistry): void {
  // 这里可以注册请求列表相关的组件
  // 由于我们已经创建了具体的组件，这里可以注册它们
  
  // 示例：注册请求列表工具栏
  // registry.register({
  //   name: 'RequestListToolbar',
  //   component: RequestListToolbar,
  //   description: '请求列表工具栏',
  //   category: 'request-list'
  // })
}

// 从配置文件加载组件注册
export async function loadComponentsFromConfig(configUrl: string, registry: ComponentRegistry = defaultRegistry): Promise<void> {
  try {
    const response = await fetch(configUrl)
    const config = await response.json()
    
    if (config.components && Array.isArray(config.components)) {
      config.components.forEach((componentConfig: any) => {
        // 这里需要根据配置动态导入组件
        // 实际实现中可能需要更复杂的模块加载逻辑
        registry.register({
          name: componentConfig.name,
          component: componentConfig.component,
          description: componentConfig.description,
          category: componentConfig.category,
          props: componentConfig.props
        })
      })
    }
  } catch (error) {
    console.warn('Failed to load components from config:', error)
  }
}

// 初始化默认组件
registerBuiltinComponents()