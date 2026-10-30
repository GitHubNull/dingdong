<template>
  <div
    class="collapsible-sidebar"
    :class="[`sidebar-${position}`, { collapsed: !open }]"
    :style="sidebarStyle"
  >
    <div class="sidebar-content" :class="{ hidden: !open }">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  open: boolean
  width?: number
  position: 'left' | 'right'
}

const props = withDefaults(defineProps<Props>(), {
  width: 250
})

const sidebarStyle = computed(() => {
  const size = props.open ? `${props.width}px` : '0px'
  const gap = props.open ? '4px' : '0px'
  return {
    width: size,
    minWidth: size,
    maxWidth: size,
    ...(props.position === 'left' ? { marginRight: gap } : { marginLeft: gap })
  }
})
</script>

<style scoped>
.collapsible-sidebar {
  @apply relative h-full flex flex-col overflow-hidden bg-white;
  transition: width 0.3s ease, margin 0.3s ease;
}

.sidebar-left {
  @apply border-r border-gray-200;
}

.sidebar-right {
  @apply border-l border-gray-200;
}

.collapsed {
  border-width: 0;
}

.sidebar-content {
  @apply flex-1 overflow-hidden;
}

.sidebar-content.hidden {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .collapsible-sidebar {
    transition: none;
  }
}
</style>
