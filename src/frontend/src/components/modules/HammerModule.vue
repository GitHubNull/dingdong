<template>
  <div class="hammer-module">
    <HammerPanel />
  </div>
</template>

<script setup lang="ts">
import HammerPanel from '@/components/hammer/HammerPanel.vue'
</script>

<style scoped>
.hammer-module {
  @apply h-full w-full min-h-0;
}
</style>
