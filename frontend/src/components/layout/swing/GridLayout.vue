<template>
  <div class="swing-grid-layout" :style="gridStyle">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 行数 */
  rows?: number
  /** 列数 */
  cols?: number
  /** 水平间距 */
  hgap?: number
  /** 垂直间距 */
  vgap?: number
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 内边距 */
  padding?: number | string
  /** 是否填充所有空间 */
  fill?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  rows: 0, // 0表示不限制行数
  cols: 1,
  hgap: 0,
  vgap: 0,
  height: 'auto',
  width: '100%',
  padding: 0,
  fill: true
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const gridStyle = computed(() => {
  const style: Record<string, any> = {
    height: formatSize(props.height),
    width: formatSize(props.width),
    padding: formatSize(props.padding),
    gap: `${props.vgap}px ${props.hgap}px`
  }
  
  // 设置网格模板
  if (props.cols > 0) {
    if (props.fill) {
      style.gridTemplateColumns = `repeat(${props.cols}, 1fr)`
    } else {
      style.gridTemplateColumns = `repeat(${props.cols}, auto)`
    }
  }
  
  if (props.rows > 0) {
    if (props.fill) {
      style.gridTemplateRows = `repeat(${props.rows}, 1fr)`
    } else {
      style.gridTemplateRows = `repeat(${props.rows}, auto)`
    }
  }
  
  return style
})
</script>

<style scoped>
.swing-grid-layout {
  @apply grid;
}

/* 子元素默认填充网格单元 */
.swing-grid-layout > :deep(*) {
  @apply w-full h-full;
}
</style>