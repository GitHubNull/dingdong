<template>
  <div class="main-view h-screen">
    <BorderLayoutMain />
  </div>
</template>

<script setup lang="ts">
import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
console.log('🔧 MainView loading HTTP proxy interface with BorderLayoutMain...')
</script>

<style scoped>
.main-view {
  background-color: #f8f9fa;
}
</style>