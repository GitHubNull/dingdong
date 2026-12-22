<!--
  应用级分栏：薄封装 dingdong-ui GSplitter。
  - 支持受控（v-model:split）或内部状态
  - 百分比区间约束 + 像素最小尺寸（随容器实测尺寸换算）
  - 自定义持久化：单轴单键（数值百分比），首次挂载兼容迁移旧 `dingdong_*_layout` JSON 键
-->
<template>
  <div ref="rootRef" class="app-splitter">
    <GSplitter
      class="app-splitter__split"
      :layout="layout"
      :split="currentSplit"
      :min-size="effectiveMinSize"
      :max-size="effectiveMaxSize"
      :disabled="disabled"
      :resizer-width="resizerWidth"
      :persistent="false"
      @update:split="onUpdateSplit"
      @resize-start="emit('resize-start')"
      @resize="emit('resize', $event)"
      @resize-end="onResizeEnd"
    >
      <template #first><slot name="first" /></template>
      <template #second><slot name="second" /></template>
    </GSplitter>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GSplitter from 'dingdong-ui/components/layout/GSplitter.vue'
import {
  clampPercent,
  resolveInitialSplit,
  writePersistedSplit,
  type LegacySplitField
} from './composables/splitStorage'

interface Props {
  layout?: 'horizontal' | 'vertical'
  /** 受控比例（v-model:split）；不传时组件内部维护 */
  split?: number
  defaultSplit?: number
  minPercent?: number
  maxPercent?: number
  /** 额外像素最小尺寸（与百分比下限取较大值） */
  minSize?: number
  maxSize?: number
  resizerWidth?: number
  disabled?: boolean
  /** 新持久化键（单轴单键，resize-end 写入百分比） */
  persistentKey?: string
  /** 旧 `dingdong_*_layout` JSON 键（首次挂载且无新键值时迁移） */
  legacyKey?: string
  legacyField?: LegacySplitField
  /** 旧键为双轴共享：迁移后仅移除本轴字段，保留另一轴给兄弟分栏 */
  legacyShared?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  layout: 'horizontal',
  defaultSplit: 50,
  minPercent: 0,
  maxPercent: 100,
  minSize: 0,
  resizerWidth: 4,
  disabled: false,
  legacyShared: false
})

const emit = defineEmits<{
  'update:split': [value: number]
  'resize-start': []
  resize: [split: number]
  'resize-end': [split: number]
}>()

const rootRef = ref<HTMLElement | null>(null)
const containerWidth = ref(0)
const containerHeight = ref(0)

const legacyField = computed<LegacySplitField>(
  () => props.legacyField ?? (props.layout === 'vertical' ? 'topHeight' : 'leftWidth')
)

const internalSplit = ref(
  resolveInitialSplit({
    defaultSplit: props.defaultSplit,
    minPercent: props.minPercent,
    maxPercent: props.maxPercent,
    persistentKey: props.persistentKey,
    legacyKey: props.legacyKey,
    legacyField: legacyField.value,
    legacyShared: props.legacyShared
  })
)

const currentSplit = computed(() => props.split ?? internalSplit.value)

const containerSize = computed(() =>
  props.layout === 'vertical' ? containerHeight.value : containerWidth.value
)

const effectiveMinSize = computed(() => {
  const percentPx = containerSize.value > 0 ? (props.minPercent / 100) * containerSize.value : 0
  return Math.max(props.minSize, percentPx)
})

const effectiveMaxSize = computed(() => {
  if (containerSize.value <= 0 || props.maxPercent >= 100) return props.maxSize
  const percentPx = (props.maxPercent / 100) * containerSize.value
  return props.maxSize === undefined ? percentPx : Math.min(props.maxSize, percentPx)
})

function measure(): void {
  const el = rootRef.value
  if (!el) return
  containerWidth.value = el.clientWidth
  containerHeight.value = el.clientHeight
}

function onUpdateSplit(value: number): void {
  const next = clampPercent(value, props.minPercent, props.maxPercent)
  if (props.split === undefined) internalSplit.value = next
  emit('update:split', next)
}

function onResizeEnd(value: number): void {
  const final = clampPercent(value, props.minPercent, props.maxPercent)
  if (props.split === undefined) internalSplit.value = final
  if (props.persistentKey) writePersistedSplit(props.persistentKey, final)
  emit('resize-end', final)
}

let observer: ResizeObserver | null = null

onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    observer = new ResizeObserver(measure)
    observer.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  observer?.disconnect()
  observer = null
})
</script>

<style scoped>
.app-splitter {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.app-splitter__split {
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
