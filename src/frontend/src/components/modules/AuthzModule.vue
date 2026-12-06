<template>
  <div class="authz-module">
    <AuthzPanel />
  </div>
</template>

<script setup lang="ts">
import AuthzPanel from '@/components/authz/AuthzPanel.vue'
</script>

<style scoped>
.authz-module {
  @apply h-full w-full min-h-0;
}
</style>
