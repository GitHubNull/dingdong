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
import {
  RiLockLine,
  RiWifiOffLine
} from '@remixicon/vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

export interface EmptyProps {
  description?: string
  image?: string
  icon?: string
  size?: 'small' | 'medium' | 'large'
  type?: 'default' | 'search' | 'network' | 'permission' | 'error'
}

const { t } = useI18n()

const props = withDefaults(defineProps<EmptyProps>(), {
  description: undefined,
  size: 'medium',
  type: 'default'
})

const emptyClasses = computed(() => {
  return [
    'g-empty',
    `g-empty--${props.size}`,
    `g-empty--${props.type}`
  ]
})

const typeIconMap: Record<NonNullable<EmptyProps['type']>, Component> = {
  default: ddIconComponent('dd-empty-box'),
  search: ddIconComponent('dd-empty-search'),
  network: RiWifiOffLine,
  permission: RiLockLine,
  error: ddIconComponent('dd-empty-error')
}

// 优先使用 icon 属性（支持 'fas fa-xxx' 或短名），否则按类型取语义图标
const displayDescription = computed(() => props.description || t('ui.empty.default'))

const emptyIcon = computed<Component>(() => {
  return resolveFasIcon(props.icon) ?? typeIconMap[props.type]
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

/* 类型图标颜色 */
.g-empty--search .g-empty__icon {
  @apply text-blue-400;
}

.g-empty--network .g-empty__icon {
  @apply text-red-400;
}

.g-empty--permission .g-empty__icon {
  @apply text-yellow-400;
}

.g-empty--error .g-empty__icon {
  @apply text-red-500;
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

/* 预设样式 */
.g-empty--search .g-empty__description {
  @apply text-blue-600;
}

.g-empty--network .g-empty__description {
  @apply text-red-600;
}

.g-empty--permission .g-empty__description {
  @apply text-yellow-600;
}

.g-empty--error .g-empty__description {
  @apply text-red-600;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-empty__icon {
    @apply text-gray-500;
  }
  
  .g-empty__description {
    @apply text-gray-400;
  }
  
  .g-empty--search .g-empty__icon {
    @apply text-blue-500;
  }
  
  .g-empty--search .g-empty__description {
    @apply text-blue-400;
  }
  
  .g-empty--network .g-empty__icon {
    @apply text-red-500;
  }
  
  .g-empty--network .g-empty__description {
    @apply text-red-400;
  }
  
  .g-empty--permission .g-empty__icon {
    @apply text-yellow-500;
  }
  
  .g-empty--permission .g-empty__description {
    @apply text-yellow-400;
  }
  
  .g-empty--error .g-empty__icon {
    @apply text-red-400;
  }
  
  .g-empty--error .g-empty__description {
    @apply text-red-400;
  }
}
</style>