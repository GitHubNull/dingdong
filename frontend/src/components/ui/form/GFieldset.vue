<template>
  <fieldset :class="fieldsetClasses" :disabled="disabled">
    <!-- 图例/标题 -->
    <legend v-if="legend || $slots.legend" :class="legendClasses">
      <slot name="legend">
        {{ legend }}
      </slot>
    </legend>
    
    <!-- 描述 -->
    <div v-if="description || $slots.description" class="g-fieldset__description">
      <slot name="description">
        {{ description }}
      </slot>
    </div>
    
    <!-- 字段内容 -->
    <div class="g-fieldset__content">
      <slot></slot>
    </div>
    
    <!-- 底部帮助信息 -->
    <div v-if="help || $slots.help" class="g-fieldset__help">
      <slot name="help">
        {{ help }}
      </slot>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface FieldsetProps {
  legend?: string
  description?: string
  help?: string
  disabled?: boolean
  required?: boolean
  error?: boolean
  errorMessage?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'default' | 'bordered' | 'filled'
  layout?: 'vertical' | 'horizontal' | 'inline'
}

const props = withDefaults(defineProps<FieldsetProps>(), {
  disabled: false,
  required: false,
  error: false,
  size: 'medium',
  variant: 'default',
  layout: 'vertical'
})

const fieldsetClasses = computed(() => {
  return [
    'g-fieldset',
    `g-fieldset--${props.size}`,
    `g-fieldset--${props.variant}`,
    `g-fieldset--${props.layout}`,
    {
      'g-fieldset--disabled': props.disabled,
      'g-fieldset--required': props.required,
      'g-fieldset--error': props.error
    }
  ]
})

const legendClasses = computed(() => {
  return [
    'g-fieldset__legend',
    {
      'g-fieldset__legend--required': props.required
    }
  ]
})
</script>

<style scoped>
.g-fieldset {
  @apply border-0 p-0 m-0 min-w-0;
}

.g-fieldset--bordered {
  @apply border border-gray-200 rounded-lg p-4;
}

.g-fieldset--filled {
  @apply bg-gray-50 rounded-lg p-4;
}

.g-fieldset--error.g-fieldset--bordered {
  @apply border-red-300;
}

.g-fieldset--error.g-fieldset--filled {
  @apply bg-red-50;
}

/* 尺寸变体 */
.g-fieldset--small {
  @apply text-sm;
}

.g-fieldset--small.g-fieldset--bordered,
.g-fieldset--small.g-fieldset--filled {
  @apply p-3;
}

.g-fieldset--large {
  @apply text-base;
}

.g-fieldset--large.g-fieldset--bordered,
.g-fieldset--large.g-fieldset--filled {
  @apply p-6;
}

/* 禁用状态 */
.g-fieldset--disabled {
  @apply opacity-60 cursor-not-allowed;
}

/* 图例/标题 */
.g-fieldset__legend {
  @apply font-semibold text-gray-900 mb-2;
}

.g-fieldset--small .g-fieldset__legend {
  @apply text-sm mb-1;
}

.g-fieldset--large .g-fieldset__legend {
  @apply text-lg mb-3;
}

.g-fieldset--bordered .g-fieldset__legend {
  @apply px-2 -ml-2;
}

.g-fieldset--error .g-fieldset__legend {
  @apply text-red-700;
}

/* 必填标记 */
.g-fieldset__legend--required::after {
  content: ' *';
  @apply text-red-500;
}

/* 描述 */
.g-fieldset__description {
  @apply text-gray-600 mb-3;
}

.g-fieldset--small .g-fieldset__description {
  @apply text-xs mb-2;
}

.g-fieldset--large .g-fieldset__description {
  @apply mb-4;
}

.g-fieldset--error .g-fieldset__description {
  @apply text-red-600;
}

/* 内容区域 */
.g-fieldset__content {
  @apply space-y-4;
}

.g-fieldset--small .g-fieldset__content {
  @apply space-y-3;
}

.g-fieldset--large .g-fieldset__content {
  @apply space-y-6;
}

/* 布局变体 */
.g-fieldset--horizontal .g-fieldset__content {
  @apply flex items-start gap-4;
}

.g-fieldset--inline .g-fieldset__content {
  @apply flex items-center gap-3;
}

.g-fieldset--horizontal.g-fieldset--small .g-fieldset__content,
.g-fieldset--inline.g-fieldset--small .g-fieldset__content {
  @apply gap-2;
}

.g-fieldset--horizontal.g-fieldset--large .g-fieldset__content,
.g-fieldset--inline.g-fieldset--large .g-fieldset__content {
  @apply gap-6;
}

/* 帮助信息 */
.g-fieldset__help {
  @apply text-gray-500 text-sm mt-2;
}

.g-fieldset--small .g-fieldset__help {
  @apply text-xs mt-1;
}

.g-fieldset--large .g-fieldset__help {
  @apply text-base mt-3;
}

.g-fieldset--error .g-fieldset__help {
  @apply text-red-600;
}

/* 响应式 */
@media (max-width: 640px) {
  .g-fieldset--horizontal .g-fieldset__content,
  .g-fieldset--inline .g-fieldset__content {
    @apply flex-col items-start gap-3;
  }
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-fieldset--bordered {
    @apply border-gray-600;
  }
  
  .g-fieldset--filled {
    @apply bg-gray-800;
  }
  
  .g-fieldset--error.g-fieldset--bordered {
    @apply border-red-600;
  }
  
  .g-fieldset--error.g-fieldset--filled {
    @apply bg-red-900 bg-opacity-20;
  }
  
  .g-fieldset__legend {
    @apply text-gray-100;
  }
  
  .g-fieldset--error .g-fieldset__legend {
    @apply text-red-400;
  }
  
  .g-fieldset__description {
    @apply text-gray-300;
  }
  
  .g-fieldset--error .g-fieldset__description {
    @apply text-red-400;
  }
  
  .g-fieldset__help {
    @apply text-gray-400;
  }
  
  .g-fieldset--error .g-fieldset__help {
    @apply text-red-400;
  }
}
</style>