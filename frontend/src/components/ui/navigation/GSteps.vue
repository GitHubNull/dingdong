<template>
  <div :class="stepsClasses">
    <div
      v-for="(step, index) in steps"
      :key="getStepKey(step, index)"
      :class="getStepClasses(index)"
    >
      <!-- 步骤图标/数字 -->
      <div class="g-step__icon-wrapper">
        <div :class="getIconClasses(index)">
          <!-- 自定义图标 -->
          <slot
            name="icon"
            :step="step"
            :index="index"
            :status="getStepStatus(index)"
          >
            <!-- 错误状态图标 -->
            <i v-if="getStepStatus(index) === 'error'" class="icon"></i>
            <!-- 完成状态图标 -->
            <i v-else-if="getStepStatus(index) === 'success'" class="icon"></i>
            <!-- 自定义图标 -->
            <i v-else-if="step.icon" class="icon"></i>
            <!-- 默认数字 -->
            <span v-else>{{ index + 1 }}</span>
          </slot>
        </div>
        
        <!-- 连接线 -->
        <div
          v-if="index < steps.length - 1"
          :class="getConnectorClasses(index)"
        ></div>
      </div>
      
      <!-- 步骤内容 -->
      <div class="g-step__content">
        <!-- 标题 -->
        <div :class="getTitleClasses(index)">
          <slot name="title" :step="step" :index="index">
            {{ step.title }}
          </slot>
        </div>
        
        <!-- 描述 -->
        <div
          v-if="step.description || $slots.description"
          :class="getDescriptionClasses(index)"
        >
          <slot name="description" :step="step" :index="index">
            {{ step.description }}
          </slot>
        </div>
        
        <!-- 子标题 -->
        <div
          v-if="step.subTitle"
          class="g-step__subtitle"
        >
          {{ step.subTitle }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface StepItem {
  title: string
  description?: string
  subTitle?: string
  icon?: string
  status?: 'wait' | 'process' | 'finish' | 'error'
  disabled?: boolean
  [key: string]: any
}

interface StepsProps {
  steps?: StepItem[]
  current?: number
  status?: 'wait' | 'process' | 'finish' | 'error'
  direction?: 'horizontal' | 'vertical'
  size?: 'small' | 'medium' | 'large'
  type?: 'default' | 'navigation' | 'dot'
  labelPlacement?: 'horizontal' | 'vertical'
  progressDot?: boolean
  clickable?: boolean
}

const props = withDefaults(defineProps<StepsProps>(), {
  steps: () => [],
  current: 0,
  status: 'process',
  direction: 'horizontal',
  size: 'medium',
  type: 'default',
  labelPlacement: 'horizontal',
  progressDot: false,
  clickable: false
})

const emit = defineEmits<{
  stepClick: [step: StepItem, index: number]
}>()

const stepsClasses = computed(() => {
  return [
    'g-steps',
    `g-steps--${props.direction}`,
    `g-steps--${props.size}`,
    `g-steps--${props.type}`,
    `g-steps--label-${props.labelPlacement}`,
    {
      'g-steps--dot': props.progressDot,
      'g-steps--clickable': props.clickable
    }
  ]
})

// 获取步骤键值
const getStepKey = (step: StepItem, index: number): string => {
  return step.key || `step-${index}`
}

// 获取步骤状态
const getStepStatus = (index: number): string => {
  const step = props.steps[index]
  
  // 如果步骤自定义了状态，优先使用
  if (step?.status) {
    return step.status
  }
  
  // 根据当前步骤和索引判断状态
  if (index < props.current) {
    return 'finish'
  } else if (index === props.current) {
    return props.status
  } else {
    return 'wait'
  }
}

// 获取步骤样式类
const getStepClasses = (index: number) => {
  const status = getStepStatus(index)
  const step = props.steps[index]
  
  return [
    'g-step',
    `g-step--${status}`,
    {
      'g-step--disabled': step?.disabled,
      'g-step--clickable': props.clickable && !step?.disabled
    }
  ]
}

// 获取图标样式类
const getIconClasses = (index: number) => {
  const status = getStepStatus(index)
  
  return [
    'g-step__icon',
    `g-step__icon--${status}`
  ]
}

// 获取连接线样式类
const getConnectorClasses = (index: number) => {
  const currentStatus = getStepStatus(index)

  return [
    'g-step__connector',
    {
      'g-step__connector--active': currentStatus === 'finish' || currentStatus === 'process'
    }
  ]
}

// 获取标题样式类
const getTitleClasses = (index: number) => {
  const status = getStepStatus(index)
  
  return [
    'g-step__title',
    `g-step__title--${status}`
  ]
}

// 获取描述样式类
const getDescriptionClasses = (index: number) => {
  const status = getStepStatus(index)
  
  return [
    'g-step__description',
    `g-step__description--${status}`
  ]
}

</script>

<style scoped>
.g-steps {
  @apply flex;
}

/* 方向 */
.g-steps--horizontal {
  @apply flex-row;
}

.g-steps--vertical {
  @apply flex-col;
}

/* 尺寸 */
.g-steps--small {
  @apply text-sm;
}

.g-steps--large {
  @apply text-base;
}

/* 步骤项 */
.g-step {
  @apply flex flex-1 relative;
}

.g-steps--horizontal .g-step {
  @apply flex-col items-center text-center;
}

.g-steps--vertical .g-step {
  @apply flex-row items-start text-left pb-6;
}

.g-steps--vertical .g-step:last-child {
  @apply pb-0;
}

/* 可点击 */
.g-step--clickable {
  @apply cursor-pointer;
}

.g-step--disabled {
  @apply opacity-50 cursor-not-allowed;
}

/* 图标包装器 */
.g-step__icon-wrapper {
  @apply relative flex-shrink-0;
}

.g-steps--horizontal .g-step__icon-wrapper {
  @apply mb-2;
}

.g-steps--vertical .g-step__icon-wrapper {
  @apply mr-3;
}

/* 图标 */
.g-step__icon {
  @apply w-8 h-8 rounded-full flex items-center justify-center font-medium;
  @apply border-2 transition-all duration-200;
}

.g-steps--small .g-step__icon {
  @apply w-6 h-6 text-xs;
}

.g-steps--large .g-step__icon {
  @apply w-10 h-10 text-lg;
}

/* 图标状态 */
.g-step__icon--wait {
  @apply bg-white border-gray-300 text-gray-500;
}

.g-step__icon--process {
  @apply bg-blue-600 border-blue-600 text-white;
}

.g-step__icon--finish {
  @apply bg-green-600 border-green-600 text-white;
}

.g-step__icon--error {
  @apply bg-red-600 border-red-600 text-white;
}

/* 点状进度条 */
.g-steps--dot .g-step__icon {
  @apply w-3 h-3 border-0 rounded-full;
}

.g-steps--dot .g-step__icon--wait {
  @apply bg-gray-300;
}

.g-steps--dot .g-step__icon--process {
  @apply bg-blue-600;
}

.g-steps--dot .g-step__icon--finish {
  @apply bg-green-600;
}

.g-steps--dot .g-step__icon--error {
  @apply bg-red-600;
}

/* 连接线 */
.g-step__connector {
  @apply absolute bg-gray-300 transition-colors duration-200;
}

.g-steps--horizontal .g-step__connector {
  @apply top-4 left-full w-full h-0.5;
  transform: translateX(-50%);
}

.g-steps--vertical .g-step__connector {
  @apply left-4 top-8 w-0.5 h-full;
  transform: translateY(-50%);
}

.g-steps--small.g-steps--horizontal .g-step__connector {
  @apply top-3;
}

.g-steps--large.g-steps--horizontal .g-step__connector {
  @apply top-5;
}

.g-steps--small.g-steps--vertical .g-step__connector {
  @apply left-3 top-6;
}

.g-steps--large.g-steps--vertical .g-step__connector {
  @apply left-5 top-10;
}

.g-step__connector--active {
  @apply bg-blue-600;
}

/* 内容区域 */
.g-step__content {
  @apply flex-1;
}

.g-steps--vertical .g-step__content {
  @apply pt-1;
}

/* 标题 */
.g-step__title {
  @apply font-medium transition-colors duration-200;
}

.g-steps--small .g-step__title {
  @apply text-xs;
}

.g-steps--large .g-step__title {
  @apply text-lg;
}

.g-step__title--wait {
  @apply text-gray-500;
}

.g-step__title--process {
  @apply text-blue-600;
}

.g-step__title--finish {
  @apply text-green-600;
}

.g-step__title--error {
  @apply text-red-600;
}

/* 描述 */
.g-step__description {
  @apply text-sm text-gray-500 mt-1 transition-colors duration-200;
}

.g-steps--small .g-step__description {
  @apply text-xs;
}

.g-step__description--process {
  @apply text-gray-600;
}

/* 子标题 */
.g-step__subtitle {
  @apply text-xs text-gray-400 mt-1;
}

/* 导航类型 */
.g-steps--navigation .g-step__icon {
  @apply rounded border-0;
}

.g-steps--navigation .g-step__icon--wait {
  @apply bg-gray-100;
}

.g-steps--navigation .g-step__icon--process {
  @apply bg-blue-100 text-blue-600;
}

.g-steps--navigation .g-step__icon--finish {
  @apply bg-green-100 text-green-600;
}

.g-steps--navigation .g-step__icon--error {
  @apply bg-red-100 text-red-600;
}

/* 垂直标签布局 */
.g-steps--label-vertical.g-steps--horizontal .g-step {
  @apply flex-col;
}

/* 响应式 */
@media (max-width: 640px) {
  .g-steps--horizontal {
    @apply flex-col;
  }
  
  .g-steps--horizontal .g-step {
    @apply flex-row items-start text-left pb-4;
  }
  
  .g-steps--horizontal .g-step:last-child {
    @apply pb-0;
  }
  
  .g-steps--horizontal .g-step__icon-wrapper {
    @apply mb-0 mr-3;
  }
  
  .g-steps--horizontal .g-step__connector {
    @apply left-4 top-8 w-0.5 h-full;
    transform: translateY(-50%);
  }
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-step__icon--wait {
    @apply bg-gray-800 border-gray-600 text-gray-400;
  }
  
  .g-step__connector {
    @apply bg-gray-600;
  }
  
  .g-step__title--wait {
    @apply text-gray-400;
  }
  
  .g-step__description {
    @apply text-gray-400;
  }
  
  .g-step__description--process {
    @apply text-gray-300;
  }
  
  .g-step__subtitle {
    @apply text-gray-500;
  }
  
  .g-steps--navigation .g-step__icon--wait {
    @apply bg-gray-700;
  }
  
  .g-steps--navigation .g-step__icon--process {
    @apply bg-blue-900 bg-opacity-30;
  }
  
  .g-steps--navigation .g-step__icon--finish {
    @apply bg-green-900 bg-opacity-30;
  }
  
  .g-steps--navigation .g-step__icon--error {
    @apply bg-red-900 bg-opacity-30;
  }
}
</style>