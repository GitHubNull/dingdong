<template>
  <div class="swing-flow-layout" :class="flowClasses" :style="containerStyle">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 对齐方式 */
  align?: 'left' | 'center' | 'right' | 'leading' | 'trailing'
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
  /** 是否自动换行 */
  wrap?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  align: 'center',
  hgap: 5,
  vgap: 5,
  height: 'auto',
  width: '100%',
  padding: 0,
  wrap: true
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const flowClasses = computed(() => {
  const classes = ['flow-layout']
  
  // 对齐方式
  switch (props.align) {
    case 'left':
    case 'leading':
      classes.push('justify-start')
      break
    case 'center':
      classes.push('justify-center')
      break
    case 'right':
    case 'trailing':
      classes.push('justify-end')
      break
  }
  
  // 换行
  if (props.wrap) {
    classes.push('flex-wrap')
  } else {
    classes.push('flex-nowrap')
  }
  
  return classes
})

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width),
  gap: `${props.vgap}px ${props.hgap}px`,
  padding: formatSize(props.padding)
}))
</script>

<style scoped>
.swing-flow-layout {
  @apply flex flex-row items-center;
}

.flow-layout {
  @apply overflow-auto;
}

/* 对于不换行的情况，子元素不会收缩 */
.flex-nowrap > :deep(*) {
  @apply flex-shrink-0;
}

/* 换行时的行间距调整 */
.flex-wrap {
  @apply content-start;
}
</style>