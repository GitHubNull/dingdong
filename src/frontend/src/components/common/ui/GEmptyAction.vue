<template>
  <button type="button" class="g-empty-action" @click="emit('click')">
    <component :is="icon" :size="26" />
    <span>{{ label }}</span>
  </button>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon: Component
  label: string
}>()

const emit = defineEmits<{
  click: []
}>()
</script>

<style scoped>
.g-empty-action {
  @apply mx-1 flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-500 hover:border-blue-400 hover:text-blue-500;
}
</style>
