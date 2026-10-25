<template>
  <div class="swing-gridbag-layout" :style="containerStyle">
    <div
      v-for="(item, index) in layoutItems"
      :key="item.key || index"
      class="gridbag-item"
      :style="getItemStyle(item.constraints)"
    >
      <slot :name="item.name" :item="item" :index="index">
        <component :is="item.component" v-if="item.component" v-bind="item.props" />
        <div v-else-if="item.content">{{ item.content }}</div>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

// GridBag约束对象
interface GridBagConstraints {
  /** 网格x坐标 */
  gridx?: number
  /** 网格y坐标 */
  gridy?: number
  /** 跨越的列数 */
  gridwidth?: number
  /** 跨越的行数 */
  gridheight?: number
  /** 水平权重 */
  weightx?: number
  /** 垂直权重 */
  weighty?: number
  /** 锚点位置 */
  anchor?: 'center' | 'north' | 'south' | 'east' | 'west' | 'northeast' | 'northwest' | 'southeast' | 'southwest'
  /** 填充方式 */
  fill?: 'none' | 'horizontal' | 'vertical' | 'both'
  /** 内边距 */
  insets?: { top?: number; left?: number; bottom?: number; right?: number }
  /** 内部x填充 */
  ipadx?: number
  /** 内部y填充 */
  ipady?: number
}

interface GridBagItem {
  name?: string
  key?: string | number
  component?: any
  props?: Record<string, any>
  content?: string
  constraints: GridBagConstraints
}

interface Props {
  /** 布局项目列表 */
  items: GridBagItem[]
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 默认间距 */
  gap?: number
  /** 内边距 */
  padding?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  items: () => [],
  height: 'auto',
  width: '100%',
  gap: 0,
  padding: 0
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const layoutItems = computed(() => props.items)

// 计算网格的总行数和列数
const gridDimensions = computed(() => {
  let maxCols = 0
  let maxRows = 0
  
  props.items.forEach(item => {
    const { gridx = 0, gridy = 0, gridwidth = 1, gridheight = 1 } = item.constraints
    maxCols = Math.max(maxCols, gridx + gridwidth)
    maxRows = Math.max(maxRows, gridy + gridheight)
  })
  
  return { cols: maxCols, rows: maxRows }
})

const containerStyle = computed(() => {
  const { cols, rows } = gridDimensions.value
  
  return {
    height: formatSize(props.height),
    width: formatSize(props.width),
    padding: formatSize(props.padding),
    gap: props.gap > 0 ? `${props.gap}px` : undefined,
    gridTemplateColumns: cols > 0 ? `repeat(${cols}, 1fr)` : 'none',
    gridTemplateRows: rows > 0 ? `repeat(${rows}, auto)` : 'none'
  }
})

// 获取单个项目的样式
const getItemStyle = (constraints: GridBagConstraints) => {
  const {
    gridx = 0,
    gridy = 0,
    gridwidth = 1,
    gridheight = 1,
    anchor = 'center',
    fill = 'none',
    insets = {},
    ipadx = 0,
    ipady = 0
  } = constraints
  
  const style: Record<string, any> = {
    gridColumnStart: gridx + 1,
    gridColumnEnd: gridx + gridwidth + 1,
    gridRowStart: gridy + 1,
    gridRowEnd: gridy + gridheight + 1
  }
  
  // 填充方式
  switch (fill) {
    case 'horizontal':
      style.width = '100%'
      break
    case 'vertical':
      style.height = '100%'
      break
    case 'both':
      style.width = '100%'
      style.height = '100%'
      break
  }
  
  // 锚点对齐
  const anchorMap = {
    center: 'center',
    north: 'start',
    south: 'end',
    east: 'end',
    west: 'start',
    northeast: 'start end',
    northwest: 'start start',
    southeast: 'end end',
    southwest: 'end start'
  }
  
  if (fill === 'none') {
    style.placeSelf = anchorMap[anchor] || 'center'
  }
  
  // 内边距
  if (insets.top || insets.right || insets.bottom || insets.left) {
    style.margin = `${insets.top || 0}px ${insets.right || 0}px ${insets.bottom || 0}px ${insets.left || 0}px`
  }
  
  // 内部填充
  if (ipadx > 0 || ipady > 0) {
    style.padding = `${ipady}px ${ipadx}px`
  }
  
  return style
}
</script>

<style scoped>
.swing-gridbag-layout {
  @apply grid;
}

.gridbag-item {
  @apply min-w-0 min-h-0;
}
</style>