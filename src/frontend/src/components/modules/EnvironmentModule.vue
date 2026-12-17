<template>
  <div class="environment-module">
    <EnvironmentPanel />
  </div>
</template>

<script setup lang="ts">
import EnvironmentPanel from '@/components/environment/EnvironmentPanel.vue'
</script>

<style scoped>
.environment-module {
  @apply h-full w-full min-h-0;
}
</style>
