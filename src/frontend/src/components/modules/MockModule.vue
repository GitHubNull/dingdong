<template>
  <div class="mock-module">
    <MockPanel />
  </div>
</template>

<script setup lang="ts">
import MockPanel from '@/components/mock/MockPanel.vue'
</script>

<style scoped>
.mock-module {
  @apply h-full w-full min-h-0;
}
</style>
