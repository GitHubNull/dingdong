<!--
  动态组件渲染器
  基于配置动态渲染组件，支持嵌套和条件渲染
-->
<template>
  <template v-if="shouldRender">
    <component 
      :is="resolveComponent"
      v-bind="resolvedProps"
      @[eventName]="handleEvent"
      v-for="(eventName, index) in eventNames"
      :key="`event-${index}`"
    >
      <!-- 插槽内容 -->
      <template v-for="(slot, slotName) in config.slots || {}" :key="slotName" v-slot:[slotName]="slotProps">
        <DynamicComponent 
          v-if="typeof slot === 'object'"
          :config="slot"
          :context="{ ...context, slotProps }"
          @dynamic-event="$emit('dynamic-event', $event)"
        />
        <span v-else v-html="interpolateText(slot)"></span>
      </template>
    
      <!-- 子组件 -->
      <DynamicComponent
        v-for="(child, index) in config.children"
        :key="`child-${index}`"
        :config="child"
        :context="context"
        @dynamic-event="$emit('dynamic-event', $event)"
      />
    </component>
  </template>
</template>

<script setup lang="ts">
import { computed, inject, type Component } from 'vue'

// 动态组件配置接口
interface DynamicComponentConfig {
  // 组件基本信息
  component: string | Component
  
  // 条件渲染
  if?: string | boolean
  show?: string | boolean
  
  // 属性配置
  props?: Record<string, any>
  attrs?: Record<string, any>
  
  // 事件配置
  events?: Record<string, string | Function>
  
  // 插槽配置
  slots?: Record<string, string | DynamicComponentConfig>
  
  // 子组件
  children?: DynamicComponentConfig[]
  
  // 样式配置
  style?: Record<string, any> | string
  class?: string | string[] | Record<string, boolean>
  
  // 循环渲染
  for?: {
    items: string // 数据源表达式
    item: string  // 当前项变量名
    index?: string // 索引变量名
    key?: string   // 唯一键表达式
  }
}

interface Props {
  config: DynamicComponentConfig
  context?: Record<string, any>
}

interface Emits {
  (e: 'dynamic-event', event: { type: string, data: any, context: any }): void
}

const props = withDefaults(defineProps<Props>(), {
  context: () => ({})
})

const emit = defineEmits<Emits>()

// 注入组件注册表
const componentRegistry = inject<Record<string, Component>>('componentRegistry', {})

// 解析组件
const resolveComponent = computed(() => {
  const { component } = props.config
  
  if (typeof component === 'string') {
    // 从注册表中查找组件
    if (componentRegistry[component]) {
      return componentRegistry[component]
    }
    
    // 内置组件
    return component
  }
  
  return component
})

// 计算是否应该渲染
const shouldRender = computed(() => {
  const { if: ifCondition, show } = props.config
  
  if (ifCondition !== undefined) {
    return evaluateExpression(ifCondition)
  }
  
  if (show !== undefined) {
    return evaluateExpression(show)
  }
  
  return true
})

// 解析属性
const resolvedProps = computed(() => {
  const { props: configProps = {}, attrs = {}, style, class: className } = props.config
  const resolved: Record<string, any> = {}
  
  // 处理普通属性
  Object.entries(configProps).forEach(([key, value]) => {
    resolved[key] = evaluateExpression(value)
  })
  
  // 处理HTML属性
  Object.entries(attrs).forEach(([key, value]) => {
    resolved[key] = evaluateExpression(value)
  })
  
  // 处理样式
  if (style) {
    if (typeof style === 'string') {
      resolved.style = interpolateText(style)
    } else {
      const resolvedStyle: Record<string, any> = {}
      Object.entries(style).forEach(([key, value]) => {
        resolvedStyle[key] = evaluateExpression(value)
      })
      resolved.style = resolvedStyle
    }
  }
  
  // 处理类名
  if (className) {
    if (typeof className === 'string') {
      resolved.class = interpolateText(className)
    } else if (Array.isArray(className)) {
      resolved.class = className.map(cls => interpolateText(cls))
    } else {
      const resolvedClass: Record<string, boolean> = {}
      Object.entries(className).forEach(([key, value]) => {
        resolvedClass[interpolateText(key)] = evaluateExpression(value)
      })
      resolved.class = resolvedClass
    }
  }
  
  return resolved
})

// 事件名列表
const eventNames = computed(() => {
  return Object.keys(props.config.events || {})
})

// 处理事件
const handleEvent = (eventName: string, ...args: any[]) => {
  const eventHandler = props.config.events?.[eventName]
  
  if (typeof eventHandler === 'string') {
    // 字符串表达式
    const result = evaluateExpression(eventHandler, { $event: args[0], $args: args })
    emit('dynamic-event', {
      type: eventName,
      data: result,
      context: props.context
    })
  } else if (typeof eventHandler === 'function') {
    // 函数处理器
    const result = eventHandler(...args)
    emit('dynamic-event', {
      type: eventName,
      data: result,
      context: props.context
    })
  }
}

// 表达式求值
const evaluateExpression = (expression: any, extraContext: Record<string, any> = {}): any => {
  if (typeof expression !== 'string') {
    return expression
  }
  
  // 简单的变量替换
  if (expression.startsWith('{{') && expression.endsWith('}}')) {
    const expr = expression.slice(2, -2).trim()
    return getNestedValue({ ...props.context, ...extraContext }, expr)
  }
  
  // 布尔表达式
  if (expression.includes('==') || expression.includes('!=') || expression.includes('>') || expression.includes('<')) {
    return evaluateBooleanExpression(expression, { ...props.context, ...extraContext })
  }
  
  return expression
}

// 文本插值
const interpolateText = (text: string): string => {
  if (typeof text !== 'string') {
    return String(text)
  }
  
  return text.replace(/\{\{([^}]+)\}\}/g, (_match, expr) => {
    const value = getNestedValue(props.context, expr.trim())
    return String(value ?? '')
  })
}

// 获取嵌套对象的值
const getNestedValue = (obj: any, path: string): any => {
  if (!path) return obj
  
  return path.split('.').reduce((current, key) => {
    return current?.[key]
  }, obj)
}

// 布尔表达式求值
const evaluateBooleanExpression = (expression: string, context: Record<string, any>): boolean => {
  // 简单的布尔表达式解析
  const operators = ['==', '!=', '>=', '<=', '>', '<']
  
  for (const op of operators) {
    if (expression.includes(op)) {
      const [left, right] = expression.split(op).map(s => s.trim())
      const leftValue = evaluateExpression(left, context)
      const rightValue = evaluateExpression(right, context)
      
      switch (op) {
        case '==': return leftValue == rightValue
        case '!=': return leftValue != rightValue
        case '>': return leftValue > rightValue
        case '<': return leftValue < rightValue
        case '>=': return leftValue >= rightValue
        case '<=': return leftValue <= rightValue
      }
    }
  }
  
  // 布尔值或变量
  return evaluateExpression(expression, context)
}
</script>

<style scoped>
/* 动态组件的基础样式 */
.dynamic-component {
  /* 基础样式可以在这里定义 */
}
</style>