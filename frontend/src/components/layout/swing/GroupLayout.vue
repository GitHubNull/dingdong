<template>
  <div class="swing-group-layout" :style="containerStyle">
    <div
      v-for="group in processedGroups"
      :key="group.id"
      class="layout-group"
      :class="group.type"
      :style="getGroupStyle(group)"
    >
      <div
        v-for="item in group.items"
        :key="item.id"
        class="group-item"
        :style="getItemStyle(item)"
      >
        <slot :name="item.name" :item="item">
          <component :is="item.component" v-if="item.component" v-bind="item.props" />
          <div v-else-if="item.content">{{ item.content }}</div>
        </slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface GroupItem {
  id: string
  name?: string
  component?: any
  props?: Record<string, any>
  content?: string
  /** 最小尺寸 */
  minSize?: number
  /** 最大尺寸 */
  maxSize?: number
  /** 首选尺寸 */
  preferredSize?: number
  /** 是否可拉伸 */
  resizable?: boolean
  /** 对齐方式 */
  alignment?: 'leading' | 'trailing' | 'center' | 'baseline'
}

interface LayoutGroup {
  id: string
  /** 组类型：sequential(顺序) 或 parallel(并行) */
  type: 'sequential' | 'parallel'
  /** 组方向：horizontal 或 vertical */
  direction?: 'horizontal' | 'vertical'
  /** 组内项目 */
  items: GroupItem[]
  /** 组间距 */
  gap?: number
  /** 组对齐 */
  alignment?: 'leading' | 'trailing' | 'center'
  /** 子组 */
  subGroups?: LayoutGroup[]
}

interface Props {
  /** 水平组定义 */
  horizontalGroup?: LayoutGroup
  /** 垂直组定义 */
  verticalGroup?: LayoutGroup
  /** 自动创建间距 */
  autoCreateGaps?: boolean
  /** 自动创建容器间距 */
  autoCreateContainerGaps?: boolean
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 内边距 */
  padding?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  autoCreateGaps: true,
  autoCreateContainerGaps: true,
  height: 'auto',
  width: '100%',
  padding: 0
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width),
  padding: formatSize(props.padding)
}))

// 处理组定义，合并水平和垂直组
const processedGroups = computed(() => {
  const groups: LayoutGroup[] = []
  
  if (props.horizontalGroup) {
    groups.push({
      ...props.horizontalGroup,
      direction: 'horizontal'
    })
  }
  
  if (props.verticalGroup) {
    groups.push({
      ...props.verticalGroup,
      direction: 'vertical'
    })
  }
  
  return groups
})

// 获取组样式
const getGroupStyle = (group: LayoutGroup) => {
  const style: Record<string, any> = {}
  
  if (group.direction === 'horizontal') {
    style.display = 'flex'
    style.flexDirection = 'row'
  } else if (group.direction === 'vertical') {
    style.display = 'flex'
    style.flexDirection = 'column'
  }
  
  if (group.type === 'sequential') {
    // 顺序组：项目按顺序排列
    if (group.gap && props.autoCreateGaps) {
      style.gap = `${group.gap}px`
    }
  } else if (group.type === 'parallel') {
    // 并行组：项目并行排列
    if (group.direction === 'horizontal') {
      style.alignItems = getAlignmentValue(group.alignment, 'cross')
    } else {
      style.justifyContent = getAlignmentValue(group.alignment, 'main')
    }
  }
  
  return style
}

// 获取项目样式
const getItemStyle = (item: GroupItem) => {
  const style: Record<string, any> = {}
  
  if (item.minSize !== undefined) {
    style.minWidth = `${item.minSize}px`
    style.minHeight = `${item.minSize}px`
  }
  
  if (item.maxSize !== undefined) {
    style.maxWidth = `${item.maxSize}px`
    style.maxHeight = `${item.maxSize}px`
  }
  
  if (item.preferredSize !== undefined) {
    style.width = `${item.preferredSize}px`
    style.height = `${item.preferredSize}px`
  }
  
  if (item.resizable) {
    style.flexGrow = 1
    style.flexShrink = 1
  } else {
    style.flexShrink = 0
  }
  
  if (item.alignment) {
    style.alignSelf = getAlignmentValue(item.alignment, 'self')
  }
  
  return style
}

// 获取对齐值
const getAlignmentValue = (alignment?: string, context: 'main' | 'cross' | 'self' = 'self') => {
  switch (alignment) {
    case 'leading':
      return context === 'main' ? 'flex-start' : 'start'
    case 'trailing':
      return context === 'main' ? 'flex-end' : 'end'
    case 'center':
      return 'center'
    case 'baseline':
      return 'baseline'
    default:
      return 'stretch'
  }
}

// 创建便捷方法
const createSequentialGroup = (items: GroupItem[], gap = 5): LayoutGroup => ({
  id: `seq-${Date.now()}`,
  type: 'sequential',
  items,
  gap
})

const createParallelGroup = (items: GroupItem[], alignment?: string): LayoutGroup => ({
  id: `par-${Date.now()}`,
  type: 'parallel',
  items,
  alignment: alignment as any
})

// 暴露便捷方法
defineExpose({
  createSequentialGroup,
  createParallelGroup
})
</script>

<style scoped>
.swing-group-layout {
  @apply relative overflow-hidden;
}

.layout-group {
  @apply w-full h-full;
}

.layout-group.sequential {
  /* 顺序组的特殊样式 */
}

.layout-group.parallel {
  /* 并行组的特殊样式 */
}

.group-item {
  @apply min-w-0 min-h-0;
}

/* 容器间距 */
.swing-group-layout[data-auto-container-gaps="true"] {
  @apply p-2;
}
</style>