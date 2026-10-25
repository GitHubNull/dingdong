<template>
  <div class="swing-spring-layout" :style="containerStyle" ref="containerRef">
    <div
      v-for="item in layoutItems"
      :key="item.id"
      class="spring-item"
      :style="getItemStyle(item)"
      :ref="el => setItemRef(item.id, el as HTMLElement | null)"
    >
      <slot :name="item.name" :item="item">
        <component :is="item.component" v-if="item.component" v-bind="item.props" />
        <div v-else-if="item.content">{{ item.content }}</div>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUpdated, nextTick } from 'vue'

// 约束类型
type Edge = 'north' | 'south' | 'east' | 'west'

interface SpringConstraint {
  /** 约束源组件ID */
  sourceId: string
  /** 源边缘 */
  sourceEdge: Edge
  /** 目标组件ID，'container'表示容器 */
  targetId: string
  /** 目标边缘 */
  targetEdge: Edge
  /** 距离/间距 */
  distance?: number
  /** 弹簧强度 */
  strength?: number
}

interface SpringItem {
  id: string
  name?: string
  component?: any
  props?: Record<string, any>
  content?: string
  /** 初始位置 */
  x?: number
  y?: number
  /** 初始尺寸 */
  width?: number
  height?: number
  /** 是否固定位置 */
  fixed?: boolean
}

interface Props {
  /** 布局项目 */
  items: SpringItem[]
  /** 约束列表 */
  constraints: SpringConstraint[]
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 内边距 */
  padding?: number | string
  /** 是否启用动画 */
  animated?: boolean
  /** 动画持续时间 */
  animationDuration?: number
}

const props = withDefaults(defineProps<Props>(), {
  items: () => [],
  constraints: () => [],
  height: '400px',
  width: '100%',
  padding: 0,
  animated: true,
  animationDuration: 300
})

const emit = defineEmits<{
  'update:constraints': [constraints: SpringConstraint[]]
}>()

const containerRef = ref<HTMLElement>()
const itemRefs = ref<Map<string, HTMLElement>>(new Map())
const itemPositions = ref<Map<string, { x: number; y: number; width: number; height: number }>>(new Map())

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width),
  padding: formatSize(props.padding),
  position: 'relative' as const
}))

const layoutItems = computed(() => props.items)

// 设置项目引用
const setItemRef = (id: string, el: HTMLElement | null) => {
  if (el) {
    itemRefs.value.set(id, el)
  } else {
    itemRefs.value.delete(id)
  }
}

// 获取项目样式
const getItemStyle = (item: SpringItem) => {
  const position = itemPositions.value.get(item.id)
  
  const style: Record<string, any> = {
    position: 'absolute',
    left: position ? `${position.x}px` : `${item.x || 0}px`,
    top: position ? `${position.y}px` : `${item.y || 0}px`
  }
  
  if (position?.width !== undefined) {
    style.width = `${position.width}px`
  } else if (item.width !== undefined) {
    style.width = `${item.width}px`
  }
  
  if (position?.height !== undefined) {
    style.height = `${position.height}px`
  } else if (item.height !== undefined) {
    style.height = `${item.height}px`
  }
  
  if (props.animated) {
    style.transition = `all ${props.animationDuration}ms ease`
  }
  
  return style
}

// 获取组件边缘坐标
const getEdgeCoordinate = (itemId: string, edge: Edge): { x?: number; y?: number } => {
  if (itemId === 'container') {
    const container = containerRef.value
    if (!container) return {}
    
    const rect = container.getBoundingClientRect()
    
    switch (edge) {
      case 'north':
        return { y: 0 }
      case 'south':
        return { y: rect.height }
      case 'west':
        return { x: 0 }
      case 'east':
        return { x: rect.width }
    }
  }
  
  const element = itemRefs.value.get(itemId)
  const position = itemPositions.value.get(itemId)
  
  if (!element || !position) return {}
  
  switch (edge) {
    case 'north':
      return { y: position.y }
    case 'south':
      return { y: position.y + position.height }
    case 'west':
      return { x: position.x }
    case 'east':
      return { x: position.x + position.width }
  }
  
  return {}
}

// 应用约束
const applyConstraints = () => {
  const newPositions = new Map(itemPositions.value)
  
  // 初始化位置
  props.items.forEach(item => {
    if (!newPositions.has(item.id)) {
      const element = itemRefs.value.get(item.id)
      const rect = element?.getBoundingClientRect()
      
      newPositions.set(item.id, {
        x: item.x || 0,
        y: item.y || 0,
        width: item.width || rect?.width || 100,
        height: item.height || rect?.height || 30
      })
    }
  })
  
  // 多次迭代以解决约束
  for (let iteration = 0; iteration < 5; iteration++) {
    let changed = false
    
    props.constraints.forEach(constraint => {
      const sourcePos = newPositions.get(constraint.sourceId)
      if (!sourcePos || props.items.find(item => item.id === constraint.sourceId)?.fixed) return
      
      const targetCoord = getEdgeCoordinate(constraint.targetId, constraint.targetEdge)
      const distance = constraint.distance || 0
      
      let newX = sourcePos.x
      let newY = sourcePos.y
      
      // 根据约束类型调整位置
      if (constraint.sourceEdge === 'west' && targetCoord.x !== undefined) {
        newX = targetCoord.x + distance
      } else if (constraint.sourceEdge === 'east' && targetCoord.x !== undefined) {
        newX = targetCoord.x - distance - sourcePos.width
      } else if (constraint.sourceEdge === 'north' && targetCoord.y !== undefined) {
        newY = targetCoord.y + distance
      } else if (constraint.sourceEdge === 'south' && targetCoord.y !== undefined) {
        newY = targetCoord.y - distance - sourcePos.height
      }
      
      if (newX !== sourcePos.x || newY !== sourcePos.y) {
        newPositions.set(constraint.sourceId, {
          ...sourcePos,
          x: newX,
          y: newY
        })
        changed = true
      }
    })
    
    if (!changed) break
  }
  
  itemPositions.value = newPositions
}

// 更新布局
const updateLayout = () => {
  nextTick(() => {
    applyConstraints()
  })
}

// 便捷方法：创建约束
const putConstraint = (sourceId: string, sourceEdge: Edge, targetId: string, targetEdge: Edge, distance = 0) => {
  const newConstraint: SpringConstraint = {
    sourceId,
    sourceEdge,
    targetId,
    targetEdge,
    distance
  }
  
  emit('update:constraints', [...props.constraints, newConstraint])
  updateLayout()
}

// 便捷方法：移除约束
const removeConstraint = (sourceId: string, sourceEdge: Edge) => {
  const index = props.constraints.findIndex(c => 
    c.sourceId === sourceId && c.sourceEdge === sourceEdge
  )
  
  if (index >= 0) {
    const newConstraints = [...props.constraints]
    newConstraints.splice(index, 1)
    emit('update:constraints', newConstraints)
    updateLayout()
  }
}

// 生命周期
onMounted(() => {
  updateLayout()
})

onUpdated(() => {
  updateLayout()
})

// 暴露方法
defineExpose({
  putConstraint,
  removeConstraint,
  updateLayout
})
</script>

<style scoped>
.swing-spring-layout {
  @apply relative overflow-hidden;
}

.spring-item {
  @apply absolute;
  /* 动画在getItemStyle中通过内联样式控制 */
}
</style>