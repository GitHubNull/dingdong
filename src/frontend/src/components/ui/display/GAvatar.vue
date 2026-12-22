<template>
  <div :class="avatarClasses" :style="avatarStyle">
    <!-- Image avatar -->
    <img
      v-if="src && !imageError"
      :src="src"
      :alt="alt"
      class="g-avatar__image"
      @error="handleImageError"
      @load="handleImageLoad"
    />
    
    <!-- Icon avatar -->
    <component
      :is="avatarIcon"
      v-else-if="avatarIcon"
      size="16"
      class="g-avatar__icon"
    />
    
    <!-- Text avatar -->
    <span
      v-else-if="displayText"
      class="g-avatar__text"
    >
      {{ displayText }}
    </span>
    
    <!-- Default user icon -->
    <DdUser
      v-else
      size="16"
      class="g-avatar__icon"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { DdUser } from '@/components/ui/icon/ddCompatIcons'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

interface Props {
  src?: string
  alt?: string
  icon?: string
  size?: number | 'small' | 'medium' | 'large'
  shape?: 'circle' | 'square'
  gap?: number
  text?: string
  backgroundColor?: string
  color?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 'medium',
  shape: 'circle',
  gap: 4,
  backgroundColor: 'rgb(var(--c-gray-100))',
  color: 'rgb(var(--c-gray-500))'
})

const imageError = ref(false)

// icon 属性（'fas fa-xxx' 或短名）→ Remix Icon 组件
const avatarIcon = computed<Component | null>(() => {
  return resolveFasIcon(props.icon)
})

const avatarClasses = computed(() => {
  const baseClasses = [
    'g-avatar',
    'inline-flex items-center justify-center font-medium overflow-hidden flex-shrink-0'
  ]

  // Shape classes
  if (props.shape === 'circle') {
    baseClasses.push('rounded-full')
  } else {
    baseClasses.push('rounded-lg')
  }

  // Size classes
  const sizeClasses = {
    small: 'w-6 h-6 text-xs',
    medium: 'w-8 h-8 text-sm',
    large: 'w-12 h-12 text-lg'
  }

  if (typeof props.size === 'string') {
    baseClasses.push(sizeClasses[props.size])
  }

  return baseClasses.join(' ')
})

const avatarStyle = computed(() => {
  const style: Record<string, string> = {
    backgroundColor: props.backgroundColor,
    color: props.color
  }

  if (typeof props.size === 'number') {
    style.width = `${props.size}px`
    style.height = `${props.size}px`
    style.fontSize = `${Math.max(props.size / 3, 12)}px`
  }

  return style
})

const displayText = computed(() => {
  if (!props.text) return ''
  
  // Extract initials from text
  const words = props.text.trim().split(/\s+/)
  if (words.length === 1) {
    return words[0].charAt(0).toUpperCase()
  } else {
    return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase()
  }
})

const handleImageError = () => {
  imageError.value = true
}

const handleImageLoad = () => {
  imageError.value = false
}
</script>

<style scoped>
.g-avatar__image {
  @apply w-full h-full object-cover;
}

.g-avatar__icon {
  @apply text-current;
}

.g-avatar__text {
  @apply font-semibold select-none;
}
</style>