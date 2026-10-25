<template>
  <div class="swing-border-layout" :style="containerStyle">
    <!-- North区域 -->
    <div v-if="$slots.north" class="border-north" :style="northStyle">
      <slot name="north" />
    </div>
    
    <!-- 中间水平区域 -->
    <div class="border-middle" :style="middleRowStyle">
      <!-- West区域 -->
      <div v-if="$slots.west" class="border-west" :style="westStyle">
        <slot name="west" />
      </div>
      
      <!-- Center区域 -->
      <div class="border-center" :style="centerStyle">
        <slot name="center">
          <slot /> <!-- 默认插槽内容放在center -->
        </slot>
      </div>
      
      <!-- East区域 -->
      <div v-if="$slots.east" class="border-east" :style="eastStyle">
        <slot name="east" />
      </div>
    </div>
    
    <!-- South区域 -->
    <div v-if="$slots.south" class="border-south" :style="southStyle">
      <slot name="south" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  /** 北区域高度 */
  northHeight?: number | string
  /** 南区域高度 */
  southHeight?: number | string
  /** 西区域宽度 */
  westWidth?: number | string
  /** 东区域宽度 */
  eastWidth?: number | string
  /** 水平间距 */
  hgap?: number
  /** 垂直间距 */
  vgap?: number
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  northHeight: 'auto',
  southHeight: 'auto',
  westWidth: 200,
  eastWidth: 200,
  hgap: 0,
  vgap: 0,
  height: '100%',
  width: '100%'
})

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width)
}))

const northStyle = computed(() => ({
  height: formatSize(props.northHeight),
  marginBottom: props.vgap > 0 ? `${props.vgap}px` : undefined
}))

const southStyle = computed(() => ({
  height: formatSize(props.southHeight),
  marginTop: props.vgap > 0 ? `${props.vgap}px` : undefined
}))

const westStyle = computed(() => ({
  width: formatSize(props.westWidth),
  marginRight: props.hgap > 0 ? `${props.hgap}px` : undefined
}))

const eastStyle = computed(() => ({
  width: formatSize(props.eastWidth),
  marginLeft: props.hgap > 0 ? `${props.hgap}px` : undefined
}))

const centerStyle = computed(() => ({
  flex: 1,
  minWidth: 0,
  minHeight: 0
}))

const middleRowStyle = computed(() => ({
  flex: 1,
  minHeight: 0
}))
</script>

<style scoped>
.swing-border-layout {
  @apply flex flex-col h-full w-full overflow-hidden;
}

.border-middle {
  @apply flex flex-row flex-1 min-h-0;
}

.border-north,
.border-south {
  @apply w-full flex-shrink-0;
}

.border-west,
.border-east {
  @apply h-full flex-shrink-0;
}

.border-center {
  @apply flex-1 h-full min-w-0 min-h-0;
}
</style>