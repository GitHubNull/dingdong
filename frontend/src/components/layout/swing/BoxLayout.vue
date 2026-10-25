<template>
  <div class="swing-box-layout" :class="layoutClasses" :style="containerStyle">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 布局方向 */
  axis?: 'x' | 'y' | 'horizontal' | 'vertical'
  /** 主轴对齐方式 */
  mainAlign?: 'start' | 'center' | 'end' | 'stretch' | 'space-between' | 'space-around' | 'space-evenly'
  /** 交叉轴对齐方式 */
  crossAlign?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  /** 间距 */
  gap?: number
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 是否允许换行 */
  wrap?: boolean
  /** 内边距 */
  padding?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  axis: 'y',
  mainAlign: 'start',
  crossAlign: 'stretch',
  gap: 0,
  height: 'auto',
  width: 'auto',
  wrap: false,
  padding: 0
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const isHorizontal = computed(() => {
  return props.axis === 'x' || props.axis === 'horizontal'
})

const layoutClasses = computed(() => {
  const classes = []
  
  // 方向
  if (isHorizontal.value) {
    classes.push('box-horizontal')
  } else {
    classes.push('box-vertical')
  }
  
  // 换行
  if (props.wrap) {
    classes.push('box-wrap')
  }
  
  // 主轴对齐
  switch (props.mainAlign) {
    case 'start':
      classes.push(isHorizontal.value ? 'justify-start' : 'justify-start')
      break
    case 'center':
      classes.push('justify-center')
      break
    case 'end':
      classes.push('justify-end')
      break
    case 'space-between':
      classes.push('justify-between')
      break
    case 'space-around':
      classes.push('justify-around')
      break
    case 'space-evenly':
      classes.push('justify-evenly')
      break
    case 'stretch':
      classes.push('justify-stretch')
      break
  }
  
  // 交叉轴对齐
  switch (props.crossAlign) {
    case 'start':
      classes.push('items-start')
      break
    case 'center':
      classes.push('items-center')
      break
    case 'end':
      classes.push('items-end')
      break
    case 'stretch':
      classes.push('items-stretch')
      break
    case 'baseline':
      classes.push('items-baseline')
      break
  }
  
  return classes
})

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width),
  gap: props.gap > 0 ? `${props.gap}px` : undefined,
  padding: formatSize(props.padding)
}))
</script>

<style scoped>
.swing-box-layout {
  @apply flex;
}

.box-horizontal {
  @apply flex-row;
}

.box-vertical {
  @apply flex-col;
}

.box-wrap {
  @apply flex-wrap;
}

/* justify-stretch 不是标准Tailwind类，使用自定义实现 */
.justify-stretch {
  justify-content: stretch;
}

/* 自定义stretch样式 */
.justify-stretch > * {
  @apply flex-1;
}

.box-vertical.justify-stretch > * {
  @apply flex-1;
}

.box-horizontal.justify-stretch > * {
  @apply flex-1;
}
</style>