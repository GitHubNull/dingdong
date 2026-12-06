<template>
  <div :class="emptyClasses">
    <!-- 图标或图片 -->
    <div class="g-empty__image">
      <slot name="image">
        <img
          v-if="image"
          :src="image"
          :alt="description"
          class="g-empty__img"
        />
        <div v-else class="g-empty__icon">
          <component :is="emptyIcon" :size="getSizeNumber()" />
        </div>
      </slot>
    </div>

    <!-- 描述文本 -->
    <div v-if="displayDescription || $slots.description" class="g-empty__description">
      <slot name="description">
        {{ displayDescription }}
      </slot>
    </div>

    <!-- 操作按钮 -->
    <div v-if="$slots.actions" class="g-empty__actions">
      <slot name="actions"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface EmptyProps {
  description?: string
  image?: string
  icon?: string
  size?: 'small' | 'medium' | 'large'
}

const { t } = useI18n()

const props = withDefaults(defineProps<EmptyProps>(), {
  description: undefined,
  size: 'medium'
})

const emptyClasses = computed(() => {
  return [
    'g-empty',
    `g-empty--${props.size}`
  ]
})

const defaultIcon = ddIconComponent('dd-empty-box')

const displayDescription = computed(() => props.description || t('ui.empty.default'))

// 优先使用 icon 属性（支持 'fas fa-xxx' 或短名），否则统一为立方体空态图标
const emptyIcon = computed<Component>(() => {
  return resolveFasIcon(props.icon) ?? defaultIcon
})

const getSizeNumber = () => {
  const sizeMap = {
    small: '48',
    medium: '64',
    large: '80'
  }
  return sizeMap[props.size]
}
</script>

<style scoped>
.g-empty {
  @apply flex flex-col items-center justify-center text-center;
}

/* 尺寸变体 */
.g-empty--small {
  @apply py-4 px-4;
}

.g-empty--medium {
  @apply py-8 px-6;
}

.g-empty--large {
  @apply py-12 px-8;
}

/* 图片/图标容器 */
.g-empty__image {
  @apply mb-4;
}

.g-empty--small .g-empty__image {
  @apply mb-2;
}

.g-empty--large .g-empty__image {
  @apply mb-6;
}

/* 图片 */
.g-empty__img {
  @apply max-w-full h-auto opacity-60;
}

.g-empty--small .g-empty__img {
  @apply max-w-24 max-h-24;
}

.g-empty--medium .g-empty__img {
  @apply max-w-32 max-h-32;
}

.g-empty--large .g-empty__img {
  @apply max-w-40 max-h-40;
}

/* 默认图标 */
.g-empty__icon {
  @apply text-gray-400;
}

.g-empty--small .g-empty__icon {
  @apply text-4xl;
}

.g-empty--medium .g-empty__icon {
  @apply text-6xl;
}

.g-empty--large .g-empty__icon {
  @apply text-7xl;
}

/* 描述文本 */
.g-empty__description {
  @apply text-gray-500 mb-4;
}

.g-empty--small .g-empty__description {
  @apply text-xs mb-2;
}

.g-empty--medium .g-empty__description {
  @apply text-sm mb-4;
}

.g-empty--large .g-empty__description {
  @apply text-base mb-6;
}

/* 操作按钮 */
.g-empty__actions {
  @apply flex flex-col sm:flex-row gap-2 justify-center;
}

.g-empty--small .g-empty__actions {
  @apply gap-1;
}

.g-empty--large .g-empty__actions {
  @apply gap-3;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-empty__icon {
    @apply text-gray-500;
  }

  .g-empty__description {
    @apply text-gray-400;
  }
}
</style>
