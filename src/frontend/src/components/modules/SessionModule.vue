<template>
  <div class="session-module">
    <SessionPanel />
  </div>
</template>

<script setup lang="ts">
import SessionPanel from '@/components/session/SessionPanel.vue'
</script>

<style scoped>
.session-module {
  @apply h-full w-full min-h-0;
}
</style>
