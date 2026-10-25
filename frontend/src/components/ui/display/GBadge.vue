<template>
  <span :class="badgeClasses">
    <slot />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  variant?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'method-get' | 'method-post' | 'method-put' | 'method-delete' | 'method-patch' | 'method-other' | 'status-success' | 'status-info' | 'status-warning' | 'status-danger' | 'status-default'
  size?: 'small' | 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'md'
})

const badgeClasses = computed(() => {
  const baseClasses = ['inline-flex', 'items-center', 'font-medium', 'rounded-full']
  
  // Size classes
  const sizeClasses = {
    small: ['px-1.5', 'py-0.5', 'text-xs'],
    sm: ['px-2', 'py-0.5', 'text-xs'],
    md: ['px-2.5', 'py-0.5', 'text-xs'],
    lg: ['px-3', 'py-1', 'text-sm']
  }
  
  // Variant classes
  const variantClasses = {
    default: ['bg-gray-100', 'text-gray-800'],
    primary: ['bg-primary-100', 'text-primary-800'],
    secondary: ['bg-gray-100', 'text-gray-800'],
    success: ['bg-success-100', 'text-success-800'],
    warning: ['bg-warning-100', 'text-warning-800'],
    danger: ['bg-danger-100', 'text-danger-800'],
    info: ['bg-cyan-100', 'text-cyan-800'],
    'method-get': ['bg-blue-100', 'text-blue-800', 'font-bold', 'uppercase', 'tracking-wide'],
    'method-post': ['bg-success-100', 'text-success-800', 'font-bold', 'uppercase', 'tracking-wide'],
    'method-put': ['bg-warning-100', 'text-warning-800', 'font-bold', 'uppercase', 'tracking-wide'],
    'method-delete': ['bg-danger-100', 'text-danger-800', 'font-bold', 'uppercase', 'tracking-wide'],
    'method-patch': ['bg-purple-100', 'text-purple-800', 'font-bold', 'uppercase', 'tracking-wide'],
    'method-other': ['bg-gray-100', 'text-gray-600', 'font-bold', 'uppercase', 'tracking-wide'],
    'status-success': ['bg-success-100', 'text-success-800'],
    'status-info': ['bg-blue-100', 'text-blue-800'],
    'status-warning': ['bg-warning-100', 'text-warning-800'],
    'status-danger': ['bg-danger-100', 'text-danger-800'],
    'status-default': ['bg-gray-100', 'text-gray-600']
  }
  
  return [
    ...baseClasses,
    ...sizeClasses[props.size],
    ...variantClasses[props.variant]
  ]
})
</script>